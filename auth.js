import { randomBytes } from 'node:crypto'
import { getAddress, verifyMessage } from 'ethers'

const challenges = new Map(), sessions = new Map()
const random = () => randomBytes(32).toString('hex')
const lifetime = 86400000
const originOverride = process.env.MEMEPROOF_ORIGIN
if (originOverride && (!originOverride.startsWith('https://') || new URL(originOverride).origin !== originOverride))
 throw Error('MEMEPROOF_ORIGIN 必须是无路径的 HTTPS 来源')
const siteHost = req => originOverride ? new URL(originOverride).host : req.headers.host
const secure = !!originOverride || process.env.RENDER === 'true' || !!process.env.RENDER_SERVICE_ID
const cookie = secure ? '__Host-mpwallet' : 'mpwallet'
const getKey = req => (req.headers.cookie || '').split(';').map(t=>t.trim()).find(t=>t.startsWith(cookie+'='))?.split('=')[1]
function put(map,key,item){
 for(const [k,v] of map)if(v.until<=Date.now())map.delete(k)
 if(map.size>=10000)throw Error()
 map.set(key,item)
}
export function currentWallet(req){
 const s=sessions.get(getKey(req))
 return s && s.until>Date.now() && s.host===siteHost(req) ? s.address : null
}
export async function auth(req,res,send){
 const host=siteHost(req)
 const origin=originOverride || (secure?'https://':'http://')+host
 if(req.method==='GET')return send(200,{address:currentWallet(req),chainId:196})
 if(req.method!=='POST'||req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return send(403,{error:'请在本站登录'})
 if(!originOverride && !(secure?/^(memeproof\.fun|www\.memeproof\.fun|memeproof\.onrender\.com)$/:/^(localhost|127\.0\.0\.1)(:\d+)?$/).test(host))return send(403,{error:'域名不匹配'})
 const set=(value,age)=>res.setHeader('Set-Cookie',cookie+'='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(secure?'; Secure':''))
 try{
 const chunks=[];let size=0
 for await(const chunk of req){size+=chunk.length;if(size>2048)return send(413,{});chunks.push(chunk)}
 const b=JSON.parse(Buffer.concat(chunks).toString())
 if(b.action==='logout'){
 sessions.delete(getKey(req));set('',0);return send(200,{address:null})
 }
 const address=getAddress(b.address)
 if(b.chainId!==196)throw Error()
 if(b.action==='challenge'){
 const nonce=random(),now=Date.now(),until=now+300000
 const message=[host+' wants you to sign in with your Ethereum account:',address,'','Sign in to MemeProof on X Layer. No transaction or token approval.','','URI: '+origin,'Version: 1','Chain ID: 196','Nonce: '+nonce,'Issued At: '+new Date(now).toISOString(),'Expiration Time: '+new Date(until).toISOString()].join('\n')
 put(challenges,nonce,{address,message,host,until})
 return send(200,{nonce,message})
 }
 if(b.action!=='verify')throw Error()
 const c=challenges.get(b.nonce)
 challenges.delete(b.nonce)
 if(!c||c.host!==host||c.address!==address||c.until<=Date.now()||typeof b.signature!=='string'||verifyMessage(c.message,b.signature)!==address)throw Error()
 const key=random()
 sessions.delete(getKey(req))
 put(sessions,key,{address,host,until:Date.now()+lifetime});set(key,86400)
 return send(200,{address,chainId:196})
 }catch{return send(401,{error:'签名不匹配或登录请求已过期，请重新登录'})}
}
