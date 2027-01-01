import {pool} from './cloud.js'
const samples=new Map()
export function aggregate(points,period){
 const width=period==='day'?86400:3600
 const grouped=new Map()
 for(const [ms,price] of points){
  if(!Number.isSafeInteger(ms)||!Number.isFinite(price)||price<=0)continue
  const time=Math.floor(ms/1000/width)*width
  const row=grouped.get(time)||[time,price,price,price,price,null]
  row[2]=Math.max(price,row[2]);row[3]=Math.min(price,row[3]);row[4]=price
  grouped.set(time,row)
 }
 return [...grouped.values()].slice(-48)
}
export function sample(id,q){
 if(!pool||!q.price||q.price<=0)return
 const prev=samples.get(id)
 if(prev&&q.at-prev<240000)return
 if(samples.size>=512)samples.delete(samples.keys().next().value)
 samples.set(id,q.at)
 const bucket=Math.floor(q.at/300000)
 pool.query('insert into mp.market_history(cache_key,at_ms,data) values ($1,$2,$3) on conflict do nothing',
 ['price:'+id+':'+bucket,q.at,{price:q.price}]).catch(()=>samples.delete(id))
}
export async function sampled(id,period){
 if(!pool)return null
 const rows=await pool.query("select at_ms,data from mp.market_history where cache_key like $1 and at_ms>$2 order by at_ms",['price:'+id+':%',Date.now()-86400000])
 const bars=aggregate(rows.rows.map(r=>[Number(r.at_ms),r.data.price]),period)
 if(bars.length<2)return null
 const at=Number(rows.rows.at(-1).at_ms)
 return {at,bars,sampled:true,stale:Date.now()-at>900000}
}
