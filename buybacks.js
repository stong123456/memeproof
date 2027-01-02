import {formatUnits,parseUnits} from 'ethers'
import {discoverable} from './rank.js'
const known={
 '0x196fa5aabd4fae32be6adeddd9e69ee3a55138d9':'安静的鹅',
 '0x69d144e18322b8e128c881f0947c76d4001fc9e9':'XENO',
 '0x724fa9f30f7eb86dc7b2fa583f6b9d71f1423b2f':'OKBALL',
 '0xae010fdb73227bf78be11504993e293c660e3915':'XLEND',
 '0xae7bbb5ff13ec13b1ac98bb2879ff0bde2659fdb':'XITTY',
  "0x2d75a31e7aa5149b4fd9633472640c083629fade": "FADE",
  "0x1540fda908099716b6225ebe977c74d93fc40100": "X0100",
  "0xc32161dfd159739e44375388cb89af82f8d1bcfe": "Superburn",
  "0x7ad96ef5d96e6489bb503b7e7d5dc4041f3d0196": "TRUX",
  "0x49bd55f18672d97d571637df8a30da9623204b99": "KADRO",
  "0x7c0b40c4ebb4ae4dab7b82f2173cd90ff6666666": "DOGEX",
  "0x8d03584c698edd8bb9e53491158dbfe328460838": "IXG"
}
function units(s){
 if(typeof s!=='string'||!/^\d{1,78}(?:\.\d{1,18})?$/.test(s))return 0n
 return parseUnits(s,18)
}
export function aggregate(rows){
 const groups=new Map()
 for(const {mint:id,body} of rows){
  const symbol=known[id]||body?.symbol
  if(!/^0x[a-f0-9]{40}$/.test(id)||typeof symbol!=='string'||!symbol.trim()||!discoverable({symbol}))continue
  for(const c of body.claims||[]){
   if(c.token!==id||!c.mechanism||!/^0x[a-f0-9]{64}$/.test(c.txid)||!/^0x[a-f0-9]{64}$/.test(c.blockHash)||!Number.isSafeInteger(c.block)||!(c.at>0&&Number.isSafeInteger(c.at)))continue
   const buy=c.buyback===true&&c.status==='链路已核实'&&['发行钱包回购转黑洞','手续费回购转黑洞','钩子回购转黑洞','路由回购转黑洞'].includes(c.kind)
   if(c.kind==='建池余量转黑洞')continue
   if(!buy&&!(c.buyback===false&&c.accounted&&c.status==='仅转入已核实'))continue
   // Earlier signed observations only stored amounts inside the generated quote.
   const amount=units(c.amount??c.quote?.match(/转入黑洞 ([\d.]+) (?:枚|FADE)$/)?.[1])
   const paid=buy?units(c.input??c.quote?.match(/支出 ([\d.]+) OKB/)?.[1]):0n
   if(!amount||(buy&&!paid))continue
   const key=id+buy
   if(!groups.has(key))groups.set(key,{id,symbol:symbol.slice(0,40),buy,rows:new Map()})
   const g=groups.get(key)
   g.rows.set(c.txid,{txid:c.txid,block:c.block,at:c.at,amount:formatUnits(amount,18),paid:buy?formatUnits(paid,18):null,launch:c.launch,feeTx:c.feeTx,walletPaid:c.walletPaid,kind:c.kind,accounted:!!(c.accounted||c.exact||c.reconciled)})
  }
 }
 const result=[]
 for(const g of groups.values()){
  const rows=[...g.rows.values()].sort((a,b)=>b.block-a.block)
  const sum=k=>formatUnits(rows.reduce((s,r)=>s+units(r[k]),0n),18)
  result.push({...g,rows,amount:sum('amount'),paid:g.buy?sum('paid'):null})
 }
 return result.sort((a,b)=>a.buy!==b.buy?Number(b.buy)-Number(a.buy):a.paid===b.paid?b.rows[0].at-a.rows[0].at:units(a.paid)>units(b.paid)?-1:1)
}
const cache=new Map()
export function since(period,at){
 const days={'24h':1,'7d':7,'30d':30,all:null}[period]
 if(days===undefined)throw Error('period')
 return days===null?0:at-days*86400000
}
export async function buybacks(pool,period){
 if(!pool)throw Error('storage unavailable')
 const at=Date.now(),from=since(period,at)
 if(cache.get(period)?.until>at)return cache.get(period).task
 const task=pool.query("select mint,jsonb_build_object('claims',jsonb_agg(claim),'symbol',max(symbol)) body from mp.flow_history where at_ms between $1 and $2 group by mint",[from,at]).then(({rows})=>{
  const result=aggregate(rows)
  const earliest=result.reduce((n,g)=>Math.min(n,g.rows.at(-1).at),at)
  return pool.query('select name,height from mp.flow_cursor').then(({rows})=>({at,earliest,period,rows:result,scan:Object.fromEntries(rows.map(x=>[x.name,Number(x.height)]))}))
 })
 cache.set(period,{task,until:at+45000})
 return task
}
