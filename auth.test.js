import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Wallet} from 'ethers'
import {Readable} from 'node:stream'
import {auth,currentWallet} from './auth.js'
const host=process.env.RENDER_SERVICE_ID?'memeproof.fun':'127.0.0.1:8795'
const origin=(process.env.RENDER_SERVICE_ID?'https':'http')+'://'+host
async function run(body,cookie,site=origin){
 const req=Readable.from([Buffer.from(JSON.stringify(body))])
 req.method='POST';req.headers={host,origin:site,cookie,'content-type':'application/json'}
 let result={}
 await auth(req,{setHeader:(_,v)=>result.cookie=v.split(';')[0]},(status,data)=>Object.assign(result,{status,data}))
 return result
}
test('X Layer login, host binding, chain, replay, logout',async()=>{
 const w=Wallet.createRandom()
 const b={action:'challenge',address:w.address,chainId:196}
 assert.equal((await run({...b,chainId:1})).status,401)
 assert.equal((await run(b,null,'https://other.test')).status,403)
 const {message,nonce}=(await run(b)).data
 assert.match(message,/Chain ID: 196/)
 const proof={...b,action:'verify',nonce,signature:await w.signMessage(message)}
 const result=await run(proof)
 assert.equal(result.status,200)
 const req={headers:{cookie:result.cookie,host}}
 assert.equal(currentWallet(req),w.address)
 assert.equal(currentWallet({headers:{...req.headers,host:'other.test'}}),null)
 assert.equal((await run(proof)).status,401)
 await run({action:'logout'},result.cookie)
 assert.equal(currentWallet(req),null)
})
test('reject different signer',async()=>{
 const b={action:'challenge',address:Wallet.createRandom().address,chainId:196}
 const {message,nonce}=(await run(b)).data
 assert.equal((await run({...b,action:'verify',nonce,signature:await Wallet.createRandom().signMessage(message)})).status,401)
})
