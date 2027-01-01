import {fetchJson} from './network.js'
import {discoverable,uniqueMarkets} from './rank.js'
import {okxMarket} from './okx.js'
import {coverage} from './coverage.js'
const valid=/^0x[a-f0-9]{40}$/
const hash=/^0x[a-f0-9]{64}$/
const topic='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const sinks=['0','dead'].map(v=>'0x'+v.padStart(64,'0'))
const hex=n=>'0x'+n.toString(16)
export function candidates(rows){
 return uniqueMarkets(rows.filter(p=>p.chain==='X Layer'&&valid.test(typeof p.id==='string'?p.id.toLowerCase():'')&&typeof p.symbol==='string'&&p.symbol.trim()&&discoverable(p)))
 .map(p=>({id:p.id.toLowerCase(),symbol:p.symbol.slice(0,80)}))
}
export async function scan(rpc,end,size=100){
 const from=Math.max(0,end-size+1)
 const query=async dest=>rpc('eth_getLogs',[{fromBlock:hex(from),toBlock:hex(end),topics:[topic,null,dest]}])
 let logs
 try{logs=await query(sinks)}catch{
   try{logs=(await Promise.all(sinks.map(query))).flat()}catch{
    if(size>50)return scan(rpc,end,50)
    throw Error('logs unavailable')
   }
 }
 const hits=new Map()
 for(const l of logs){
   if(l.removed||!valid.test(l.address)||!hash.test(l.transactionHash)||!hash.test(l.data)||!BigInt(l.data)||l.topics?.length!==3||l.topics[0]!==topic||!sinks.includes(l.topics[2])||!/^0x0{24}[a-f0-9]{40}$/.test(l.topics[1])||l.topics[1]===sinks[0]||!(Number(l.blockNumber)>=from&&Number(l.blockNumber)<=end))continue
   hits.set(l.transactionHash+l.address,{id:l.address,txid:l.transactionHash,height:Number(l.blockNumber)})
 }
 return {from,end,hits:[...hits.values()].slice(-80)}
}
const markets=new Map(),history=new Map()
let next=0,pending,page=0
export function universe(rpc){
 if(pending&&Date.now()<next)return pending
 next=Date.now()+90000
 pending=refresh(rpc)
 return pending
}
async function refresh(rpc){
 const term=['WOKB','XDOG','XLayer','XENO','PotatoSwap','OKB','X Layer','xcat','FADE','IXG','KADRO','DOGEX','X0100','TRUX','XLIQ','QORBIT'][page++%16]
 const [ok,pools,dex,range]=await Promise.all([okxMarket(),coverage(),fetchJson('https://api.dexscreener.com/latest/dex/search?q='+encodeURIComponent(term),{signal:AbortSignal.timeout(4500)}).catch(()=>null),
 (async()=>{
 if(Number(await rpc('eth_chainId'))!==196)throw Error()
 const head=Number(await rpc('eth_blockNumber'))-12
 if(!Number.isSafeInteger(head)||head<500)throw Error()
 return scan(rpc,head)
 })().catch(()=>null)])
 const pairs=(dex?.pairs||[]).filter(p=>['xlayer','x-layer'].includes(p.chainId)).map(p=>({chain:'X Layer',id:p.baseToken?.address,symbol:p.baseToken?.symbol}))
 const now=Date.now()
 for(const row of candidates([...ok.rows,...pools.rows,...pairs]))markets.set(row.id,{...row,at:now})
 for(const hit of range?.hits||[])history.set(hit.id+hit.txid,{...hit,at:now})
 for(const map of [markets,history])for(const [k,v] of map)if(now-v.at>86400000||map.size>600)map.delete(k)
 return {at:now,rows:[...markets.values()],range,hits:[...history.values()],sources:{okx:ok.rows.length,pools:candidates(pools.rows).length,dex:candidates(pairs).length}}
}
export function hints(id){return [...history.values()].filter(h=>h.id===id).slice(-2)}
