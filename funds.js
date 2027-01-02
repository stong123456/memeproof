import {formatUnits,parseUnits} from 'ethers'
import {metadata,factory,manager,launch,initialize,hook,pad} from './fingerprint.js'
import {ixg,ixgReport} from './ixg.js'
import {fade} from './fee-flow.js'
import {signSnapshot} from './seal.js'
const [trade,fee]=["0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec","0x7c3342e42617562e39a7e6b635c6f1113d521f93db678f79b2573ab6ab506e41"]
const venues=[hook,'0xf472f301b1a28d46efe520d14443d4029ceda8ec']
const transfer='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const swap='0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f'
const zero=pad('0x0'),hex=n=>'0x'+n.toString(16),fmt=n=>formatUnits(n,18)
const words=l=>/^0x(?:[0-9a-f]{64})+$/.test(l.data)?l.data.slice(2).match(/.{64}/g).map(x=>BigInt('0x'+x)):[]
const addr=t=>/^0x0{24}[0-9a-f]{40}$/.test(t)&&t!==zero?'0x'+t.slice(-40):null
export function identity(mint,r){
 if(r?.status!=='0x1'||(r.to!==factory&&r.to!==r.from)||!addr(pad(r.from)))return
 const logs=r.logs.filter(l=>!l.removed&&l.transactionHash===r.transactionHash&&l.blockHash===r.blockHash)
 const e=logs.find(l=>l.address===factory&&l.topics[0]===launch&&l.topics[1]===pad(mint)&&l.topics[2]===pad(r.from)&&words(l)[1]===BigInt(r.from))
 if(!e)return
 const pool=e.data.slice(0,66)
 const init=logs.find(l=>l.address===manager&&l.topics[0]===initialize&&l.topics[1]===pool&&l.topics[2]===zero&&l.topics[3]===pad(mint))
 const venue=venues.find(v=>words(init||{})[2]===BigInt(v))
 if(!venue||!logs.some(l=>l.address===mint&&l.topics[0]===transfer&&l.topics[1]===zero&&l.topics[2]===pad(venue)&&words(l)[0]>0n))return
 if(r.to===r.from&&!logs.some(l=>l.address===r.from&&l.topics[0]===distribution&&l.topics[1]===pad(mint)))return
 return {issuer:r.from,launch_tx:r.transactionHash,pool_id:pool,venue,born:Number(r.blockNumber)}
}
const distribution='0x5a586a26c312b75cf2b1c19a1cc883455c9ef37a301aa7f0aed968c83e8dfd2d'
export function allocations(mint,r){
 const role=identity(mint,r)
 if(!role||r.from!==r.to)return []
 const result=[]
 const logs=r.logs.filter(l=>!l.removed&&l.transactionHash===r.transactionHash&&l.blockHash===r.blockHash)
 for(const [i,l] of logs.entries()){
  const dst=addr(l.topics[2])
  if(i<4||!dst||dst===r.from||l.address!==r.from||l.topics[0]!==distribution||l.topics[1]!==pad(mint))continue
  const move=logs[i-1],buy=logs[i-2],qty=words(l)[0]
  if(!qty||move.address!==mint||move.topics[0]!==transfer||move.topics[1]!==pad(manager)||move.topics[2]!==pad(dst)||words(move)[0]!==qty)continue
  const [router,side,paid,out,a,b]=words(buy)
  if(buy.address!==role.venue||buy.topics[0]!==trade||buy.topics[1]!==pad(mint)||buy.topics[2]!==pad(r.from)||side!==1n||out!==qty||b==null)continue
  const s=logs.slice(i-5<0?0:i-5,i-2).find(x=>x.address===manager&&x.topics[0]===swap&&x.topics[1]===role.pool_id&&BigInt(x.topics[2])===router)
  if(!s||words(s)[1]!==qty||a+b-BigInt.asIntN(256,words(s)[0])!==paid)continue
  result.push({mint,src:r.from,dst,idx:Number(move.logIndex),height:role.born,txid:r.transactionHash,qty:String(qty),origin:'allocation'})
 }
 return result
}
async function resolve(pool,rpc,mint,head){
 let lo=1,hi=head
 if(mint===ixg)hi=Number('0x4c335c1')
 else {
  const exists=async h=>{
   const code=await rpc('eth_getCode',[mint,hex(h)])
   if(!/^0x(?:[0-9a-f]{2})*$/.test(code))throw Error('code')
   return code!=='0x'
  }
  if(!await exists(hi))return
  while(hi-lo>=100){
   const mid=Math.floor((lo+hi)/2)
   if(await exists(mid))hi=mid
   else lo=mid+1
  }
 }
 const logs=await rpc('eth_getLogs',[{address:factory,topics:[launch,pad(mint)],fromBlock:hex(mint===ixg?hi:lo),toBlock:hex(hi)}])
 const l=logs.find(l=>!l.removed)
 let role
 if(l){
  const receipt=await rpc('eth_getTransactionReceipt',[l.transactionHash])
  if(receipt?.blockHash!==l.blockHash||receipt.transactionHash!==l.transactionHash)throw Error('launch')
  role=identity(mint,receipt)
  if(role){
   const edges=allocations(mint,receipt)
   if(edges.length)await pool.query('insert into mp.wallet_edges select * from jsonb_populate_recordset(null::mp.wallet_edges,$1::jsonb) on conflict do nothing',[JSON.stringify(edges)])
  }
 }
 await pool.query('insert into mp.fund_roles(mint,issuer,launch_tx,pool_id,venue,born) values($1,$2,$3,$4,$5,$6) on conflict(mint) do nothing',[mint,role?.issuer,role?.launch_tx,role?.pool_id,role?.venue,role?.born])
}
export function sale(role,mint,r){
 if(!role?.issuer||r?.status!=='0x1'||r.from!==role.issuer||Number(r.blockNumber)<=role.born)return
 const logs=r.logs.filter(l=>!l.removed&&l.blockHash===r.blockHash&&l.transactionHash===r.transactionHash)
 const trades=logs.filter(l=>l.address===role.venue&&l.topics[0]===trade&&l.topics[1]===pad(mint)&&l.topics[2]===pad(role.issuer))
 if(trades.length!==1)return
 const [actor,side,net,qty,a,b]=words(trades[0])
 if(side!==0n||!net||!qty||b==null)return
 const via='0xbb8ca112ec75db02f9efec50593f99b7c4a74f3e'
 const routed=r.to==='0x7c5bee2a8091c3ef39072f64f18fac913060aeaf'&&actor===BigInt(via)
 if(!routed&&actor!==BigInt(r.to))return
 const payer=routed?via:role.issuer
 if(routed&&!logs.some(l=>l.address===mint&&l.topics[0]===transfer&&l.topics[1]===pad(role.issuer)&&l.topics[2]===pad(via)&&words(l)[0]===qty))return
 const paid=logs.filter(l=>l.address===mint&&l.topics[0]===transfer&&l.topics[1]===pad(payer)&&l.topics[2]===pad(manager))
 if(paid.length!==1||words(paid[0])[0]!==qty)return
 const matched=logs.find(l=>l.address===manager&&l.topics[0]===swap&&l.topics[1]===role.pool_id&&l.topics[2]===pad(routed?via:r.to)&&words(l).length===6&&words(l)[0]===net+a+b&&BigInt.asIntN(256,words(l)[1])===-qty)
 return matched?net:null
}
export function parseMove(l){
 const [type,asset,user,currency]=l.topics,mint=addr(asset),recipient=addr(user)
 if(l.removed||!mint||!recipient||!venues.includes(l.address))return
 const [actor,side,amount,qty,a,b]=words(l)
 const base={mint,txid:l.transactionHash,idx:Number(l.logIndex),height:Number(l.blockNumber),recipient}
 if(type===fee&&currency===zero&&actor===BigInt(recipient)&&side>0n)return {...base,kind:'claimed',amount:String(side)}
 if(type===trade&&b!=null&&[0n,1n].includes(side)&&amount>0n&&qty>0n)
  return {...base,kind:side?'in':'out',amount:String(a+b),tokens:String(qty)}
}
async function recentIssuers(pool,rpc){
 const {rows}=await pool.query(`select p.mint,p.example,max(m.height) latest from mp.fund_moves m
  join mp.chain_projects p using(mint) left join mp.fund_roles r using(mint)
  where m.kind='out' and p.family='Xeno · 工厂发行' and m.height>p.first_block and (r.mint is null or (r.issuer is null and r.attribution is null))
  group by p.mint,p.example order by latest desc limit 8`)
 for(const {mint,example} of rows){
  const r=await rpc('eth_getTransactionReceipt',[example])
  if(!r||r.transactionHash!==example)continue
  const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false])
  if(block.hash!==r.blockHash||!block.transactions.includes(example))continue
  const role=identity(mint,r)
  const edges=allocations(mint,r)
  await pool.query(`with put as (insert into mp.wallet_edges select * from jsonb_populate_recordset(null::mp.wallet_edges,$8::jsonb) on conflict do nothing)
  insert into mp.fund_roles as f(mint,issuer,launch_tx,pool_id,venue,born,attribution) values($1,$2,$3,$4,$5,$6,$7)
  on conflict(mint) do update set issuer=excluded.issuer,launch_tx=excluded.launch_tx,pool_id=excluded.pool_id,venue=excluded.venue,born=excluded.born,attribution=excluded.attribution where f.issuer is null`,
  [mint,role?.issuer,role?.launch_tx,role?.pool_id,role?.venue,role?.born,role?(r.to===r.from?'batch':'factory'):'unresolved',JSON.stringify(edges)])
 }
}
async function roles(pool,rpc,head){
  const todo=await pool.query(`select h.mint from mp.flow_history h left join mp.fund_roles r using(mint)
   where r.mint is null and h.claim->>'buyback'='true' group by h.mint order by (h.mint=$1) desc,count(*) desc limit 2`,[ixg])
  const active=await pool.query("select m.mint from mp.fund_moves m left join mp.fund_roles r using(mint) where m.kind='out' and r.mint is null group by m.mint order by count(*) desc limit 2")
  for(const {mint} of [...todo.rows,...active.rows])await resolve(pool,rpc,mint,head).catch(()=>console.warn('issuer pending',mint))
}
async function confirm(pool,rpc){
  const candidates=await pool.query(`select m.*,r.issuer,r.pool_id,r.venue,r.born from mp.fund_moves m join mp.fund_roles r using(mint)
   where kind='out' and recipient=issuer order by height desc limit 16`)
  for(const row of candidates.rows){
   const r=await rpc('eth_getTransactionReceipt',[row.txid])
   if(r?.transactionHash!==row.txid||Number(r.blockNumber)!==Number(row.height))continue
   const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false])
   if(block.hash!==r.blockHash||!block.transactions.includes(row.txid))continue
   const net=sale(row,row.mint,r)
   await pool.query('update mp.fund_moves set kind=$4,tokens=$5,via=$6 where mint=$1 and txid=$2 and idx=$3',[row.mint,row.txid,row.idx,net?'sale':'uncertain',net?.toString(),net&&r.to==='0x7c5bee2a8091c3ef39072f64f18fac913060aeaf'?'0xbb8ca112ec75db02f9efec50593f99b7c4a74f3e':null])
  }
}
export function normalizeCost(c){
 const input=c.input??c.quote?.match(/支出 ([0-9.]+) OKB/)?.[1]
 const allocated=c.allocated??c.quote?.match(/分配 ([0-9.]+) OKB/)?.[1]
 const valid=v=>typeof v==='string'&&/^\d{1,78}(?:\.\d{1,18})?$/.test(v)
 return valid(input)?{...c,input,allocated:valid(allocated)?allocated:null}:null
}
let running=false
export async function trackFunds(pool,node){
 const rpc=async(...args)=>{
  for(let i=0;i<3;i++){
   await new Promise(resolve=>setTimeout(resolve,[180,950,2400][i]))
   try{return await node(...args)}catch(e){if(i===2)throw e}
  }
 }
 if(running)return
 running=true
 try{
  if(Number(await rpc('eth_chainId'))!==196)return
  const head=Number(await rpc('eth_blockNumber'))-12
  if(!Number.isSafeInteger(head)||head<1000)return
  await recentIssuers(pool,rpc).catch(()=>console.warn('Recent issuer pending'))
  await confirm(pool,rpc).catch(()=>console.warn('Sale pending'))
  const names=await pool.query("select r.mint from mp.fund_roles r where issuer is not null and token_symbol is null order by exists(select from mp.fund_moves m where m.mint=r.mint and m.kind='sale') or exists(select from mp.wallet_exits x where x.mint=r.mint and net is not null) desc,random() limit 5")
  for(const {mint} of names.rows){
   const info=await metadata(mint,hex(head),rpc).catch(()=>null)
   if(info)await pool.query('update mp.fund_roles set token_symbol=$2 where mint=$1',[mint,info.symbol])
  }
  const discovery=roles(pool,rpc,head).catch(e=>console.warn('Roles pending',e.code))
  try{
  const {rows:[range]}=await pool.query('select min(lo) lo,max(hi) hi from mp.fund_ranges')
  let start=Number(range.hi||head-100)+1,back=Number(range.lo||start)-1
  for(let i=0;i<5;i++){
   const live=start<=head,lo=live?start:back-99,hi=live?Math.min(head,lo+99):back
   if(!live&&lo<head-86400)break
   const logs=await rpc('eth_getLogs',[{address:venues,topics:[[trade,fee]],fromBlock:hex(lo),toBlock:hex(hi)}])
   if(!Array.isArray(logs)||logs.some(l=>!(Number(l.blockNumber)>=lo&&Number(l.blockNumber)<=hi)))throw Error('range')
   const rows=logs.map(parseMove).filter(Boolean)
   await pool.query(`with events as (insert into mp.fund_moves select * from jsonb_populate_recordset(null::mp.fund_moves,$1::jsonb) on conflict do nothing)
    insert into mp.fund_ranges values($2,$3,$4) on conflict do nothing`,[JSON.stringify(rows),lo,hi,Date.now()])
   if(live)start=hi+1
   else back=lo-1
  }
  }finally{await discovery}
 }finally{running=false}
}
export function overlap(buys,sales){
 let pair=null
 for(const s of sales)for(const b of buys){
  const gap=Math.abs(Number(s.height)-Number(b.block))
  if(gap<=300&&(!pair||gap<pair.gap))pair={gap,buy:b.txid,sell:s.txid,buyBlock:b.block,sellBlock:Number(s.height)}
 }
 return pair
}
const cache=new Map()
export function funds(pool,rpc,id){
 const old=cache.get(id)
 if(old&&old.until>Date.now())return old.task
 const task=report(pool,rpc,id).catch(e=>{cache.delete(id);throw e})
 if(cache.size>=128)cache.delete(cache.keys().next().value)
 cache.set(id,{task,until:Date.now()+60000})
 return task
}
async function report(pool,rpc,id){
 if(Number(await rpc('eth_chainId'))!==196)throw Error('chain')
 const {rows:[range]}=await pool.query('select min(lo) lo,max(hi) hi from mp.fund_ranges')
 if(!range.hi)throw Error('warming')
 const end=Number(range.hi),start=Math.max(Number(range.lo),end-86399)
 const {rows:[role]}=await pool.query('select * from mp.fund_roles where mint=$1',[id])
 const {rows:moves}=await pool.query("select * from mp.fund_moves where mint=$1 and height between $2 and $3 order by height desc",[id,start,end])
 const {rows:history}=await pool.query("select claim from mp.flow_history where mint=$1 and claim->>'buyback'='true' and (claim->>'block')::bigint<=$2 order by at_ms desc",[id,end])
 const priced=history.map(r=>normalizeCost(r.claim)).filter(Boolean)
 const buys=priced.filter(c=>c.block>=start)
 const sales=moves.filter(m=>m.kind==='sale')
 const receipts=moves.filter(m=>m.kind==='claimed'&&m.recipient===role?.issuer)
 const trades=moves.filter(m=>m.kind!=='claimed')
 const uncertain=trades.filter(m=>m.recipient===role?.issuer&&['out','uncertain'].includes(m.kind))
 const sum=(list,key)=>fmt(list.reduce((n,l)=>n+BigInt(l[key]),0n))
 const costs=list=>fmt(list.reduce((n,c)=>n+parseUnits(c.input,18),0n))
 const profile=history.find(r=>r.claim.profile?.implementation)?.claim.profile
 const wallet=profile?.router||(id===fade?'0xbc051a13ed3f8a45c85d4fca5a06bba63114d6db':role?.issuer)
 const balance=async a=>{
  if(!a)return null
  const raw=await rpc('eth_getBalance',[a,hex(end)]).catch(()=>null)
  return /^0x[a-f0-9]+$/.test(raw)?fmt(BigInt(raw)):null
 }
 const [block,first]=await Promise.all([rpc('eth_getBlockByNumber',[hex(end),false]),rpc('eth_getBlockByNumber',[hex(start),false])])
 const issuerBalance=await balance(role?.issuer)
 const reserve=wallet===role?.issuer?issuerBalance:await balance(wallet)
 const paid=costs(buys),claimed=role?.issuer?sum(receipts,'amount'):null
 const allocated=buys.filter(c=>c.allocated||(c.profile?.implementation&&c.accounted))
 const routed=allocated.length?fmt(allocated.reduce((n,c)=>n+parseUnits(c.allocated||c.input,18),0n)):null
 const proof=m=>({txid:m.txid,height:Number(m.height),amount:fmt(BigInt(m.kind==='sale'?m.tokens:m.amount))})
 const ix=id===ixg?await ixgReport(pool).catch(()=>null):null
 return signSnapshot({kind:'statement',section:'funds',token:id,chain:196,checked:Date.now(),start,end,hash:block.hash,from:Number(first.timestamp)*1000,to:Number(block.timestamp)*1000,
  issuer:role?.issuer,launch:role?.launch_tx,issuerBalance,venue:role?.venue,wallet,reserve,source:profile?'回购路由':id===fade?'费用分配合约':wallet?'发行钱包':null,
  routed,allocated:allocated.length,paid,buys:buys.length,archived:costs(priced),unpriced:history.length-priced.length,fees:trades.length?sum(trades,'amount'):null,trades:trades.length,claimed,
  sales:sales.length,proceeds:sum(sales,'tokens'),uncertain:uncertain.length,overlap:overlap(buys,sales),ix,
  evidence:{sale:sales.slice(0,5).map(proof),claimed:receipts.slice(0,5).map(proof),buy:buys.slice(0,5).map(c=>({txid:c.txid,height:c.block,amount:c.input})),unconfirmed:uncertain.slice(0,3).map(m=>({txid:m.txid,height:Number(m.height)}))}})
}
