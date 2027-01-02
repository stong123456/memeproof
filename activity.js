import {formatUnits,parseUnits} from 'ethers'
export function activity(events,buys,head){
 const groups=new Map()
 for(const e of events){
  if(!e.net||!e.seller||e.height>head||e.height<=head-86400||e.height<e.born)continue
  const g=groups.get(e.mint)||new Map()
  g.set(e.txid,e)
  groups.set(e.mint,g)
 }
 const result=[]
 for(const [mint,entries] of groups){
  const list=[...entries.values()].sort((a,b)=>b.height-a.height)
  const total=list.reduce((n,e)=>n+parseUnits(e.net,18),0n)
  const tagged=list.map(e=>{
   const tags=[]
   const nearby=list.filter(x=>x.height<=e.height&&x.height>=e.height-60)
   if(new Set(nearby.map(x=>x.seller)).size>=3)tags.push('集体卖出')
   if(e.height-e.born<=300)tags.push('发行后快速卖出')
   const buy=buys.filter(b=>b.mint===mint&&Math.abs(b.height-e.height)<=300).sort((a,b)=>Math.abs(a.height-e.height)-Math.abs(b.height-e.height))[0]
   if(buy)tags.push('回购期间卖出')
   return {...e,tags,buy}
  })
  result.push({mint,symbol:list[0].symbol,total:formatUnits(total,18),sellers:new Set(list.map(e=>e.seller)).size,tags:[...new Set(tagged.flatMap(e=>e.tags))],sales:tagged})
 }
 return result.sort((a,b)=>Number(b.total)-Number(a.total))
}
