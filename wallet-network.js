import {activity} from './activity.js'
import {formatUnits} from 'ethers'
import {manager,factory,hook,pad} from './fingerprint.js'
import {sale} from './funds.js'
import {signSnapshot} from './seal.js'
const transfer='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const excluded=new Set(['0xbb8ca112ec75db02f9efec50593f99b7c4a74f3e',manager,hook,factory,'0xf472f301b1a28d46efe520d14443d4029ceda8ec','0x'+'0'.repeat(40),'0x'+'dead'.padStart(40,'0')])
const hex=n=>'0x'+n.toString(16)
export function edge(l){
 if(l.removed||l.topics?.length!==3||l.topics[0]!==transfer||!l.topics.slice(1).every(t=>/^0x0{24}[a-f0-9]{40}$/.test(t))||!/^0x[a-f0-9]{64}$/.test(l.data)||!BigInt(l.data))return
 const [src,dst]=l.topics.slice(1).map(t=>'0x'+t.slice(-40))
 if(src===dst||excluded.has(src)||excluded.has(dst))return
 return {mint:l.address,txid:l.transactionHash,idx:Number(l.logIndex),height:Number(l.blockNumber),src,dst,qty:String(BigInt(l.data))}
}
const before=(a,b)=>+a.height<+b.height||(+a.height===+b.height&&a.idx<b.idx)
export function paths(issuer,rows){
 const first=new Map(),second=new Map(),result=[]
 for(const r of rows.slice().sort((a,b)=>a.height-b.height||a.idx-b.idx)){
  if(r.dst===issuer)continue
  if(r.src===issuer){first.set(r.dst,r);result.push([r]);continue}
  const parent=first.get(r.src)
  if(!parent||!before(parent,r)||parent.txid===r.txid)continue
  const key=r.src+':'+r.dst
  if(!second.has(key)||second.get(key)!==r.txid)result.push([parent,r])
  second.set(key,r.txid)
 }
 return result
}
export function linkExit(routes,exit){
 return routes.filter(path=>{
  const tail=path.at(-1)
  return tail.dst===exit.seller&&before(tail,exit)&&tail.txid!==exit.txid&&exit.height-path[0].height<=86400
 }).sort((a,b)=>b.at(-1).height-a.at(-1).height||b.at(-1).idx-a.at(-1).idx)[0]
}
async function scan(pool,rpc,roles,lo,hi,back){
 if(lo>hi||!roles.length)return
 const ids=roles.map(r=>r.mint)
 const logs=await rpc('eth_getLogs',[{address:ids,topics:[transfer],fromBlock:hex(lo),toBlock:hex(hi)}])
 if(!Array.isArray(logs)||logs.some(l=>!ids.includes(l.address)||!(Number(l.blockNumber)>=lo&&Number(l.blockNumber)<=hi)))throw Error('range mismatch')
 const rows=logs.map(edge).filter(Boolean)
 await pool.query(`with put as (insert into mp.wallet_edges select * from jsonb_populate_recordset(null::mp.wallet_edges,$1::jsonb) on conflict do nothing)
 insert into mp.wallet_scans as s select unnest($2::text[]),$3,$4
 on conflict(mint) do update set lo=least(s.lo,excluded.lo),hi=greatest(s.hi,excluded.hi)
 where s.hi+1>=excluded.lo and s.lo<=excluded.hi+1`,[JSON.stringify(rows),ids,lo,hi])
 for(const r of roles){r.lo=Math.min(r.lo??lo,lo);r.hi=Math.max(r.hi??hi,hi)}
}
async function exits(pool,rpc){
 const {rows}=await pool.query(`select m.*,r.pool_id,r.venue,r.born,r.issuer from mp.fund_moves m join mp.fund_roles r using(mint)
 where m.kind='out' and m.recipient<>r.issuer and exists(select from mp.wallet_edges b
 where b.mint=m.mint and b.dst=m.recipient and b.height<=m.height and b.height>=m.height-86400
 and (b.src=r.issuer or exists(select from mp.wallet_edges a where a.mint=b.mint and a.src=r.issuer and a.dst=b.src and a.height<=b.height)))
 and not exists(select from mp.wallet_exits x where x.mint=m.mint and x.txid=m.txid and x.idx=m.idx)
 order by m.height desc limit 18`)
 for(const row of rows){
  const r=await rpc('eth_getTransactionReceipt',[row.txid])
  if(!r||r.transactionHash!==row.txid||Number(r.blockNumber)!==Number(row.height))continue
  const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false])
  if(block.hash!==r.blockHash||!block.transactions.includes(row.txid))continue
  const net=sale({...row,issuer:row.recipient},row.mint,r)
  await pool.query('insert into mp.wallet_exits values($1,$2,$3,$4,$5,$6,$7) on conflict do nothing',[row.mint,row.txid,row.idx,row.height,row.recipient,row.tokens,net?.toString()])
 }
}
let busy=false
export async function walletTick(pool,node){
 const rpc=async(...args)=>{
  for(const ms of [120,1300,3000]){
   await new Promise(resolve=>setTimeout(resolve,ms))
   try{return await node(...args)}catch(e){if(ms===3000)throw e}
  }
 }
 if(busy)return
 busy=true
 try{
  if(Number(await rpc('eth_chainId'))!==196)return
  const head=Number(await rpc('eth_blockNumber'))-12
  if(!Number.isSafeInteger(head)||head<1000)return
  const {rows}=await pool.query('select r.mint,r.born::int,s.lo::int,s.hi::int from mp.fund_roles r left join mp.wallet_scans s using(mint) where r.issuer is not null order by s.hi nulls first')
  if(!rows.length)return
  for(let i=0;i<4;i++){
   const group=rows.filter(r=>r.hi==null||r.hi<head).sort((a,b)=>(a.hi??0)-(b.hi??0)).slice(0,60)
   if(!group.length)break
   const lo=group[0].hi==null?head-99:group[0].hi+1
   await scan(pool,rpc,group.filter(r=>r.hi===group[0].hi),lo,Math.min(head,lo+99))
  }
  await exits(pool,rpc).catch(()=>console.warn("Recipient checks pending"))
  for(let i=0;i<12;i++){
   const group=rows.filter(r=>r.lo>Math.max(r.born,head-86400)).sort((a,b)=>b.lo-a.lo)
   if(!group.length)break
   if(i%3===0)group.reverse()
   const hi=group[0].lo-1
   const next=group.find(r=>r.lo<hi+1)?.lo
   const lo=Math.max(hi-99,next??0)
   await scan(pool,rpc,group.filter(r=>r.lo===hi+1).slice(0,60),lo,hi,true)
  }
 }finally{busy=false}
}
const cache=new Map()
export async function walletFeed(pool,id){
 const old=cache.get(id)
 if(old?.until>Date.now())return old.value
 const {rows:roles}=await pool.query(`select r.mint,r.issuer,r.born,r.token_symbol,r.launch_tx,r.attribution,s.lo,s.hi from mp.fund_roles r left join mp.wallet_scans s using(mint) where r.issuer is not null and ($1='' or r.mint=$1)`,[id])
 const {rows:edges}=await pool.query(`select e.* from mp.wallet_edges e join mp.fund_roles r using(mint) join mp.wallet_scans s using(mint)
 where ($1='' or e.mint=$1) and e.dst<>'0xbb8ca112ec75db02f9efec50593f99b7c4a74f3e' and e.height>=s.hi-86400 and e.height>=r.born and (e.src=r.issuer or exists(select from mp.wallet_edges a where a.mint=e.mint and a.src=r.issuer and a.dst=e.src and a.height<=e.height))`,[id])
 const {rows:out}=await pool.query("select * from mp.wallet_exits where net is not null and ($1='' or mint=$1)",[id])
 const {rows:direct}=await pool.query("select mint,height,recipient seller,txid,tokens net,idx,via from mp.fund_moves where kind='sale' and ($1='' or mint=$1) and height>(select max(hi)-86400 from mp.fund_ranges) order by height desc",[id])
 const events=[]
 for(const role of roles){
  const mint=role.mint,issuer=role.issuer
  const routes=paths(issuer,edges.filter(e=>e.mint===mint))
  const emit=(type,path,x)=>events.push({type,born:Number(role.born),symbol:role.token_symbol,seller:x.seller,via:x.via,mint,issuer,launch:role.launch_tx,path,height:Number(x.height),txid:x.txid,idx:x.idx,net:x.net?formatUnits(BigInt(x.net),18):null,qty:x.qty})
  for(const p of routes)emit(p[0].origin==='allocation'&&p.length===1?'allocation':'transfer',p,p.at(-1))
  for(const x of out.filter(x=>x.mint===mint)){
   const p=linkExit(routes,x)
   if(p)emit(p[0].origin==='allocation'?'allocatedSale':'linked',p,x)
  }
  for(const x of direct.filter(x=>x.mint===mint))emit(x.via?'routed':'direct',[],x)
 }
 events.sort((a,b)=>b.height-a.height||b.idx-a.idx)
 const buys=id?(await pool.query("select txid,(claim->>'block')::int height,claim->>'input' amount from mp.flow_history where mint=$1 and claim->>'buyback'='true' and claim ? 'input' order by at_ms desc limit 100",[id])).rows:[]
 const head=Number((await pool.query("select max(hi) h from mp.fund_ranges")).rows[0].h)
 const sales=events.filter(e=>e.net)
 const nearby=!id&&sales.length?(await pool.query(`select mint,txid,(claim->>'block')::int height,claim->>'input' amount from mp.flow_history where mint=any($1) and claim->>'buyback'='true' and (claim->>'block')::bigint>$2`,[[...new Set(sales.map(e=>e.mint))],head-86700])).rows:[]
 const board=id?undefined:activity(sales,nearby,head).slice(0,40)
 const value=signSnapshot({board,head,buys,kind:'statement',section:'wallets',chain:196,token:id,checked:Date.now(),tracked:roles.filter(r=>r.hi).length,role:id?roles[0]:undefined,events:events.slice(0,id?60:150)})
 if(cache.size>=128)cache.delete(cache.keys().next().value)
 cache.set(id,{until:Date.now()+20000,value})
 return value
}
