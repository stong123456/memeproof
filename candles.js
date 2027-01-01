import { fetchJson } from './network.js'
import { validAddress } from './solana.js'
const addr = /^0x[a-f0-9]{40}$/i
const root = 'https://api.geckoterminal.com/api/v2/networks/'
export function parseBars(data,id){
  const base=data?.meta?.base?.address
  if(!base || (addr.test(id) ? base.toLowerCase()!==id.toLowerCase() : base!==id)) throw Error('交易池代币不匹配')
  const rows=new Map()
  for(const row of data.data.attributes.ohlcv_list){
    if(!Array.isArray(row)||row.length!==6||!row.every(Number.isFinite)) continue
    const [t,o,h,l,c,v]=row
    if(!Number.isSafeInteger(t)||t<=0||t>Date.now()/1000+60||l<=0||v<0||h<Math.max(o,c)||l>Math.min(o,c))continue
    rows.set(t,row)
  }
  return [...rows.values()].sort((a,b)=>a[0]-b[0]).slice(-48)
}
import history from './historical-bars.json' with {type:'json'}
const recent = new Map(history.map(row=>[row.id+':'+row.period,row]))
const cache=new Map()
let active=0
export async function candles(q,lookup){
  const [token,period]=q.split(':')
  const evm=addr.test(token), id=evm?token.toLowerCase():token
  const key=id+':'+period
  const old=cache.get(key)
  if(old?.until>Date.now())return old.task
  if(active>=4)throw Error('请稍后再试')
  active++
  const task=(async()=>{
    const network=evm?'x-layer':'solana'
    const prefix=root+network+'/'
    const read=url=>fetchJson(url,{signal:AbortSignal.timeout(5500)})
    const pools=new Set()
    if(id==='0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb')pools.add('0x59a94ded8ad2943992a2df652d26762dbe269834')
    if(recent.has(key))pools.add(recent.get(key).pool)
    if(!pools.size){
      const rows=await lookup(id).catch(()=>[])
      for(const p of rows)if(p.id===id && (evm?addr.test(p.pool):validAddress(p.pool)))pools.add(p.pool)
    }
    if(!pools.size){
      const data=await read(prefix+'tokens/'+id+'/pools')
      for(const p of data.data)if(evm?addr.test(p.attributes.address):validAddress(p.attributes.address))pools.add(p.attributes.address)
    }
    for(const pool of [...pools].slice(0,2)){
      try{
        const data=await read(prefix+'pools/'+pool+'/ohlcv/'+period+'?aggregate=1&limit=48')
        const bars=parseBars(data,id)
        if(bars.length)return {bars,pool,at:Date.now(),network}
      }catch{}
    }
    return {bars:[]}
  })().catch(()=>({bars:[]})).then(result=>{
    if(result.bars.length){
      if(recent.size>=256)recent.delete(recent.keys().next().value)
      recent.set(key,result)
      return result
    }
    const prior=recent.get(key)
    const entry=cache.get(key)
    if(entry)entry.until=Date.now()+12000
    return prior && Date.now()-prior.at<86400000 ? {...prior,stale:true}:result
  }).finally(()=>active--)
  if(cache.size>=256)cache.delete(cache.keys().next().value)
  cache.set(key,{task,until:Date.now()+60000})
  return task
}
