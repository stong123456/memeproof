import {launch,buyback,initialize,hookBuy,hookBurn,manager,hook,factory,pad,metadata} from './fingerprint.js'
import {ledgerHook,ledgerEvent} from './swap-paths.js'
import {sample} from './radar.js'
import {inspectTx} from './actions.js'
import {mechanism} from './fee-flow.js'
const zero=pad('0x0'),dead=pad('0xdead'),hex=n=>'0x'+n.toString(16)
const hash=/^0x[a-f0-9]{64}$/
export function classify(logs){
 const valid=logs.filter(l=>!l.removed&&hash.test(l.transactionHash)&&hash.test(l.blockHash)&&Number.isSafeInteger(Number(l.blockNumber)))
 const pools=new Set(valid.filter(l=>l.address===manager&&l.topics[0]===initialize&&l.topics[2]===zero&&l.data.slice(130,194)===pad(hook).slice(2)).map(l=>l.transactionHash+l.topics[1]+l.topics[3]))
 const projects=new Map(),events=new Map()
 for(const l of valid){
  const [t,a,b,c]=l.topics,txid=l.transactionHash,height=Number(l.blockNumber)
  const word=t===launch||t===buyback||t===ledgerEvent?a:b
  if(!/^0x0{24}[a-f0-9]{40}$/.test(word)||word===zero)continue
  const mint='0x'+word.slice(-40)
  if(t===launch&&l.address===factory&&pools.has(txid+l.data.slice(0,66)+a))projects.set(mint,{mint,txid,height})
  const kind=t===ledgerEvent&&l.address===ledgerHook?'ledger':t===buyback&&b===zero?'router':t===hookBuy&&l.address==='0x191de0cb778aa85c35af385e1fe0ac82bdf6eacc'?'hook':t===hookBurn&&l.address==='0xf7f1e3c61d1e1cbd513628689498353c693a03a0'&&a===dead&&c===dead?'burn':null
  if(kind)events.set(mint+txid,{mint,txid,height,kind,block_hash:l.blockHash})
 }
 return {projects:[...projects.values()],events:[...events.values()]}
}
async function scan(pool,rpc,head,name,edge,limit){
 const live=name==='protocolLive'
 for(let i=0;i<limit;i++){
  const start=live?edge+1:Math.max(0,edge-99),end=live?Math.min(head,edge+100):edge
  if(start>end||end>head||(!live&&end<head-604800))break
  const logs=await rpc('eth_getLogs',[{fromBlock:hex(start),toBlock:hex(end),topics:[[launch,initialize,buyback,hookBuy,hookBurn,ledgerEvent]]}])
  if(!Array.isArray(logs)||logs.some(l=>!(Number(l.blockNumber)>=start&&Number(l.blockNumber)<=end)))throw Error('range')
  const {projects,events}=classify(logs)
  if(projects.length)await pool.query(`insert into mp.chain_projects as p(mint,family,first_block,last_block,example)
   select mint,'Xeno · 工厂发行',height,height,txid from jsonb_to_recordset($1::jsonb) e(mint text,height bigint,txid text)
   on conflict(mint) do update set first_block=least(p.first_block,excluded.first_block)`,[JSON.stringify(projects)])
  if(events.length)await pool.query(`insert into mp.chain_events(mint,txid,height,kind,block_hash)
   select mint,txid,height,kind,block_hash from jsonb_to_recordset($1::jsonb) e(mint text,txid text,height bigint,kind text,block_hash text) on conflict do nothing`,[JSON.stringify(events)])
  edge=live?end:start-1
  await pool.query('insert into mp.flow_cursor values($1,$2) on conflict(name) do update set height='+ (live?'greatest':'least')+'(flow_cursor.height,excluded.height)',[name,edge])
 }
}
async function verify(pool,rpc,e,archive){
 const {mint,txid}=e
 let logs
 const r=await inspectTx(mint,txid,rpc,v=>{logs=v})
 if(r.blockHash!==e.block_hash||r.height!==Number(e.height))throw Error('fork')
 const [claim]=mechanism([r],[],mint)
 if(!claim?.buyback&&!claim?.accounted)await sample(pool,rpc,r,logs,claim)
 if(!claim||e.kind==='router'&&!claim.profile&&!claim.buyback)return
 if(e.kind==='sink'&&!claim.buyback&&!claim.accounted&&!claim.profile)return
 const meta=await metadata(mint,hex(r.height),rpc)
 await archive(pool,mint,meta.symbol,[claim])
 const p=claim.profile
 await pool.query(`insert into mp.chain_projects as p(mint,symbol,family,code_hash,implementation,router,first_block,last_block,example,verified)
 values($1,$2,$3,$4,$5,$6,$7,$7,$8,$9)
 on conflict(mint) do update set first_block=least(p.first_block,excluded.first_block),last_block=greatest(p.last_block,excluded.last_block),
 symbol=excluded.symbol,code_hash=excluded.code_hash,implementation=excluded.implementation,router=excluded.router,
 family=excluded.family,example=excluded.example,verified=excluded.verified
 where (not p.verified and excluded.verified) or (p.last_block<=excluded.last_block and (not p.verified or excluded.verified))`,
 [mint,meta.symbol,p?.family||claim.kind,meta.codeHash,p?.implementation,p?.router,r.height,txid,claim.buyback])
}
let running=false
export async function protocolTick(pool,rpc,archive){
 if(running)return
 running=true
 try{
  if(Number(await rpc('eth_chainId'))!==196)return
  const head=Number(await rpc('eth_blockNumber'))-12
  if(!Number.isSafeInteger(head)||head<100)return
  const cursors=Object.fromEntries((await pool.query('select name,height from mp.flow_cursor')).rows.map(r=>[r.name,Number(r.height)]))
  for(const name of ['protocolLive','protocolBack']){
   await scan(pool,rpc,head,name,cursors[name]??head-1,name==='protocolLive'?5:5).catch(err=>console.warn(name,err.code||'range pending'))
  }
  const {rows}=await pool.query('select * from mp.chain_events where not done and retry_at<=now() order by (attempts=0) desc,retry_at,height desc limit 25')
  for(const e of rows){
   let ok=false
   try{if(e.kind!=='sink'||!(await pool.query("select 1 from mp.flow_history where mint=$1 and txid=$2 and claim->>'blockHash'=$3 and (claim->>'accounted'='true' or claim->>'buyback'='true')",[e.mint,e.txid,e.block_hash])).rowCount)await verify(pool,rpc,e,archive)
    ok=true}catch(err){console.warn('event pending',e.txid,err.code||'rpc')}
   await pool.query("update mp.chain_events set done=$4,attempts=attempts+1,retry_at=now()+interval '1 minute'*least(360,power(2,least(attempts,9))) where mint=$1 and txid=$2 and kind=$3 and not done",[e.mint,e.txid,e.kind,ok])
  }
 }finally{running=false}
}
