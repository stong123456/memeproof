import {createLeague,handleLeague} from './league.js'
import {call as solana} from './trace.js'
import {DatabaseSync} from 'node:sqlite'
import {statement} from './statement.js'
import {signSnapshot} from './seal.js'
import {handleRecheck} from './recheck.js'
import pools from './pools.json' with {type:'json'}
import {discover} from './discovery.js'
import {stats,activity} from './watchdb.js'
import {publicPosts} from './announcements.js'
import {anchor} from './anchor.js'
import {readFileSync,readdirSync} from 'node:fs'
import {report} from './report.js'
import {tracker} from './collector.js'
const cache=new Map()
async function read(url,body,retry=true){
 const key=url+JSON.stringify(body)
 const old=cache.get(key)
 if(old?.until>Date.now())return old.data
 const res=await fetch(url,{signal:AbortSignal.timeout(10000),...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})})
 if(retry && res.status>=500){await new Promise(resolve=>setTimeout(resolve,900));return read(url,body,false)} if(!res.ok)throw Error('来源暂不可用 '+res.status)
 const data=await res.json()
 if(data.error)throw Error('节点查询失败')
 if(cache.size>200)cache.clear()
 cache.set(key,{data,until:Date.now()+20000})
 return data
}
async function rpc(method,params=[]){
 return (await read('https://rpc.xlayer.tech',{jsonrpc:'2.0',id:1,method,params})).result
}
const dex='https://api.dexscreener.com/'
const gecko='https://api.geckoterminal.com/api/v2/networks/x-layer/'
const sol=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/
function pool(x){
 const a=x.attributes
 return {id:x.relationships.base_token.data.id.split('_')[1],symbol:a.name.split(' / ')[0],name:a.name,chain:'X Layer',url:'https://www.geckoterminal.com/x-layer/pools/'+a.address,volume:a.volume_usd.h24,cap:a.market_cap_usd,price:a.base_token_price_usd,pool:a.address}
}
function pair(x){
 return {id:x.baseToken.address,name:x.baseToken.name,symbol:x.baseToken.symbol,chain:'Solana',url:x.url,volume:x.volume?.h24,cap:x.marketCap,price:x.priceUsd,img:x.info?.imageUrl,pool:x.pairAddress,dex:x.dexId}
}
async function api(path,q){
 if(path==='statement'&&sol.test(q)){
 const data=await monitor.get(q)
 const snapshot=statement(data)
 return snapshot?{...data,receipt:signSnapshot({...snapshot,kind:'statement'})}:data
 }
 if(path==='claims'){if(q&&!sol.test(q))throw Error('无效地址');return monitor.get(q)}
 if(path==='archive'){
 if(q&&/^0x[0-9a-f]{64}$/.test(q))return JSON.parse(readFileSync('.local/receipts/'+q+'.json','utf8'))
 return readdirSync('.local/receipts').filter(x=>/^0x[0-9a-f]{64}\.json$/.test(x)).map(f=>{
 const r=JSON.parse(readFileSync('.local/receipts/'+f,'utf8'))
 const p=JSON.parse(r.payload)
 return {id:p.mint,digest:r.digest,checked:p.checked,lock:p.wallet.locks?.items.some(x=>x.transaction),burn:p.wallet.txs.some(x=>x.burns.length)}
 }).filter(x=>x.lock||x.burn).sort((a,b)=>b.checked-a.checked).slice(0,12)
 }
 if(path==='stored'&&/^0x[0-9a-f]{64}$/.test(q)){
 try{return JSON.parse(readFileSync('.local/anchors/'+q+'.json','utf8'))}catch{return {}}
 }
 if(path==='anchor')return anchor(q,rpc)
 if(path==='watch')return stats(q)
 if(path==='events'){const [id,page]=q.split(':');return activity(id,Math.max(0,Number(page)||0)*50)}
 if(path==='posts')return publicPosts().filter(p=>p.claims.length)
 if(path==='report')return report(q,api,rpc,monitor)
 if(path==='proof'){
 if(sol.test(q)){
 const r=await read('https://api.mainnet-beta.solana.com',{jsonrpc:'2.0',id:1,method:'getAccountInfo',params:[q,{encoding:'jsonParsed'}]})
 const info=r.result.value?.data?.parsed?.info
 if(!info||!('mintAuthority' in info))throw Error('无可用记录')
 return {slot:r.result.context.slot,mint:info.mintAuthority,freeze:info.freezeAuthority}
 }
 if(/^0x[a-f0-9]{40}$/i.test(q)){
 const height=await rpc('eth_blockNumber')
 const code=await rpc('eth_getCode',[q,height])
 if(!code||code==='0x')throw Error('无合约记录')
 return {height:Number(height),size:(code.length-2)/2}
 }
 throw Error('无效地址')
 }
 if(path==='pump'){
 const a=await read('https://frontend-api-v3.pump.fun/coins/currently-live?limit=50&offset=0')
 return a.filter(x=>sol.test(x.mint)&&!x.hidden&&!x.nsfw&&!x.is_banned&&x.chain_id?.startsWith('solana')).map(x=>({id:x.mint,twitter:x.twitter,live:x.is_currently_live,symbol:x.symbol,name:x.name,chain:'Pump.fun',url:'https://pump.fun/coin/'+x.mint,img:x.image_uri,description:x.description,creator:x.creator,tx:x.create_tx,complete:x.complete,volume1h:x.volume_1h_usd,volume:x.volume_24h_usd,cap:x.market_cap_usd,price:x.price_usd,pool:x.pump_swap_pool,time:x.last_trade_timestamp}))
 }
 if(path==='block'){
 const [chain,b]=await Promise.all([rpc('eth_chainId'),rpc('eth_getBlockByNumber',['latest',false])])
 if(Number(chain)!==196)throw Error('网络不符')
 return {height:Number(b.number),count:b.transactions.length,time:Number(b.timestamp)*1000}
 }
 if(path==='x'||/^0x[a-f0-9]{40}$/i.test(q)){
 let a
 try{a=await read(gecko+(path==='x'?'pools':'tokens/'+q+'/pools'))}
 catch(e){
 const rows=pools.rows.filter(p=>!q||p.id.toLowerCase()===q.toLowerCase())
 if(!rows.length)throw e
 return rows.map(p=>({...p,directoryTime:pools.time}))
 }
 return [...new Map(a.data.map(pool).filter(x=>!q||x.id.toLowerCase()===q.toLowerCase()).reverse().map(x=>[x.id,x])).values()].reverse()
 }
 if(path==='cto'){
 const a=(await read(dex+'community-takeovers/latest/v1')).filter(x=>x.chainId==='solana'&&sol.test(x.tokenAddress)).slice(0,20)
 if(!a.length)return []
 const pairs=await read(dex+'tokens/v1/solana/'+a.map(x=>x.tokenAddress).join(','))
 return a.map(x=>{let p=pairs.find(y=>y.baseToken.address===x.tokenAddress);return {...(p?pair(p):{id:x.tokenAddress,name:x.description,symbol:x.tokenAddress.slice(0,6),chain:'Solana',url:x.url}),img:x.icon,claim:x.claimDate,description:x.description}})
 }
 if(path==='search'&&q&&q.length<=80){
 const a=sol.test(q)?await read(dex+'tokens/v1/solana/'+q):(await read(dex+'latest/dex/search?q='+encodeURIComponent(q))).pairs
 const rows=a.filter(x=>x.chainId==='solana'&&(!sol.test(q)||x.baseToken.address===q)).map(pair)
 return [...new Map(rows.reverse().map(x=>[x.id,x])).values()].reverse()
 }
 throw Error('请输入有效地址或名称')
}
const monitor=tracker(api)
function setup(server){
 const league=createLeague(new DatabaseSync('.local/league.sqlite'),{projects:()=>api('pump'),rpc:solana})
 const settle=()=>league.tick().catch(()=>console.warn('MemeLeague 采样失败，将在下轮重试'))
 settle()
 const leagueTimer=setInterval(settle,60000)
 leagueTimer.unref()
 server.httpServer?.once('close',()=>clearInterval(leagueTimer))
 const scanX=()=>discover().catch(()=>{});scanX();const xTimer=setInterval(scanX,900000);xTimer.unref();server.httpServer?.once('close',()=>clearInterval(xTimer))
 monitor.start();const timer=setInterval(monitor.start,60000);timer.unref();server.httpServer?.once('close',()=>clearInterval(timer))
 server.middlewares.use('/api',async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 const u=new URL(req.url,'http://localhost')
 if(u.pathname==='/league')return handleLeague(req,res,league,u)
 if(u.pathname==='/recheck')return handleRecheck(req,res,rpc)
 try{res.end(JSON.stringify(await api(u.pathname.slice(1),u.searchParams.get('q')||'')))}
 catch(e){res.statusCode=502;res.end(JSON.stringify({error:e.message}))}
 })
}
export default {server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**']}},plugins:[{name:'proof-api',configureServer:setup,configurePreviewServer:setup}]}


