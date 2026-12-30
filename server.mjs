import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import config from './vite.config.js'
const files=new Map(),limits=new Map()
let inFlight=0,handler
const server=createServer(async(req,res)=>{
 const send=(status,body)=>{res.statusCode=status;res.end(body)}
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
 if(!['GET','HEAD'].includes(req.method)&&!(req.method==='POST'&&['/api/recheck','/api/league'].includes(req.url)))return send(405,'')
 const path=req.url.split('?')[0]
 if(path==='/api/health'){res.setHeader('Content-Type','application/json');return send(200,JSON.stringify({app:'MemeProof',version:process.env.RENDER_GIT_COMMIT?.slice(0,8),mode:'web'}))}
 if(path.startsWith('/api/')){
 if(!/^\/api\/(league|statement|recheck|claims|archive|anchor|stored|report|proof|search|pump|x|block|cto|posts|watch|events)$/.test(path)||req.url.length>450)return send(404,'{}')
 if(path==='/api/watch'){res.setHeader('Content-Type','application/json');return send(200,'{"localOnly":true,"rows":[]}')}
 if(path==='/api/events'||path==='/api/archive'&&!/^0x[0-9a-f]{64}$/.test(new URL(req.url,'http://localhost').searchParams.get('q')))return send(200,'[]')
 const ip=req.headers['cf-connecting-ip']||req.socket.remoteAddress
 const n=(limits.get(ip)||0)+(req.method==='POST'||['/api/statement','/api/recheck','/api/anchor','/api/report'].includes(path)?12:1)
 limits.set(ip,n)
 if(n>240||inFlight>=16)return send(429,'{"error":"请稍后再试"}')
 inFlight++
 try{req.url=req.url.slice(4);await handler(req,res)}catch{send(502,'{}')}finally{inFlight--}
 return
 }
 const file=path==='/'?'/index.html':path
 if(!/^\/(proof\.svg|example\.json|index\.html|logo\.svg|duck\.webp|assets\/[\w-]+\.(css|js))$/.test(file))return send(404,'')
 try{
 if(!files.has(file))files.set(file,readFileSync('dist'+file))
 res.setHeader('Content-Type',({json:'application/json',html:'text/html; charset=utf-8',svg:'image/svg+xml',webp:'image/webp',css:'text/css',js:'text/javascript'})[file.split('.').pop()])
 send(200,files.get(file))
 }catch{send(404,'')}
})
setInterval(()=>limits.clear(),60000).unref()
config.plugins[0].configureServer({httpServer:server,middlewares:{use(_,fn){handler=fn}}})
server.listen(Number(process.env.PORT||10000),'0.0.0.0')
