import {routers} from './routes.js'
import {extendIXG} from './ixg.js'
import {inspectTx} from './actions.js'
import {mechanism} from './fee-flow.js'
import {seeds} from './routes.js'
import {universe} from './universe.js'
const hex=n=>'0x'+n.toString(16)
export async function archive(pool,id,symbol,claims){
 const rows=claims.filter(c=>c.mechanism&&c.token===id)
 if(!rows.length)return
 await pool.query(`insert into mp.flow_history as h(mint,txid,symbol,at_ms,claim)
 select $1,c->>'txid',$2,(c->>'at')::bigint,c from jsonb_array_elements($3::jsonb) c
 on conflict(mint,txid) do update set symbol=coalesce(excluded.symbol,h.symbol),claim=excluded.claim,at_ms=excluded.at_ms
 where h.claim->>'blockHash' <> excluded.claim->>'blockHash' or
 (h.claim is distinct from excluded.claim and (not (h.claim ? 'profile') or excluded.claim ? 'profile') and
 (not (h.claim ? 'feeTx') or excluded.claim ? 'feeTx') and
 (h.claim->>'reconciled' is distinct from 'true' or excluded.claim->>'reconciled'='true') and
 (h.claim->>'accounted' is distinct from 'true' or excluded.claim->>'accounted'='true' or excluded.claim ? 'issuer'))`,[id,symbol,JSON.stringify(rows)])
}
let busy=false
export async function indexFlows(pool,rpc){
 if(busy)return
 busy=true
 try{
  if(Number(await rpc('eth_chainId'))!==196)return
  const head=Number(await rpc('eth_blockNumber'))-12
  if(!Number.isSafeInteger(head)||head<100)return
  const {rows}=await universe(rpc)
  const prior=(await pool.query("select mint id,max(symbol) symbol from mp.flow_history group by mint")).rows

  const symbols=new Map(rows.map(p=>[p.id,p.symbol]))
  const more=rows.map(p=>p.id).filter(id=>!seeds[id])
  const offset=Math.floor(head/100)*40%Math.max(1,more.length)
  const ids=[...new Set([...Object.keys(seeds),...prior.map(p=>p.id),...more.slice(offset),...more.slice(0,offset)])].slice(0,80)
  const cursors=Object.fromEntries((await pool.query('select name,height from mp.flow_cursor')).rows.map(r=>[r.name,Number(r.height)]))
  const origin=cursors.origin??head
  await pool.query("insert into mp.flow_cursor values('origin',$1) on conflict do nothing",[origin])
  let cycle
  const recheck=async()=>{
   const queue=(await pool.query("select mint,txid,symbol from mp.flow_history where mint=any($1) and claim->>'kind'='兑换后转黑洞' and not (claim ? 'reviewed') order by at_ms desc limit 10",[Object.keys(routers)])).rows
   for(const row of queue){
    const r=await inspectTx(row.mint,row.txid,rpc)
    const claims=mechanism([r],[],row.mint).map(c=>({...c,reviewed:true}))
    await archive(pool,row.mint,row.symbol,claims)
   }
  }
  await extendIXG(pool,rpc,head).catch(()=>console.warn('IXG range pending'))
  for(const name of ['recent','history']){
   cycle=Date.now()
   let edge=cursors[name]??origin
   for(let i=0;i<(name==='recent'?3:16);i++){
    if(Date.now()-cycle>42000)break
    const start=name==='recent'?edge+1:Math.max(0,edge-99)
    const end=name==='recent'?Math.min(edge+100,head):edge
    if(start>end)break
    const logs=await rpc('eth_getLogs',[{address:ids,topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',null,'0x'+'dead'.padStart(64,'0')],fromBlock:hex(start),toBlock:hex(end)}])
    const found=new Map()
    for(const l of logs)if(!l.removed&&ids.includes(l.address)&&/^0x[a-f0-9]{64}$/.test(l.data)&&BigInt(l.data)>0n)found.set(l.address+l.transactionHash,l)
    for(const {address:id,transactionHash:tx} of found.values()){
     const r=await inspectTx(id,tx,rpc)
     const claims=mechanism([r],[],id)
     await archive(pool,id,symbols.get(id),claims)
    }
    edge=name==='recent'?end:start-1
    await pool.query('insert into mp.flow_cursor values($1,$2) on conflict(name) do update set height=excluded.height',[name,edge])
   }
  }

  await recheck().catch(()=>console.warn("Router review pending"))
 }finally{busy=false}
}
