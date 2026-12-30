import {createHash} from 'node:crypto'
import * as pq from 'xlayer-pqc/ml-dsa'
const keys=pq.generate()
const digest=text=>new Uint8Array(createHash('sha256').update(text).digest())
export function verifyReceipt(r){
 const m=digest(r.payload)
 return pq.toHex(m)===r.digest&&pq.verify(pq.fromHex(r.publicKey),m,pq.fromHex(r.signature))
}
export async function seal(snapshot,rpc){
 const payload=JSON.stringify({domain:'memeproof.fun/evidence/v1',...snapshot})
 const m=digest(payload),sig=pq.sign(keys.secretKey,m)
 const request=pq.ethCallRequest(pq.encodeVerifyInput(keys.publicKey,sig,m))
 const receipt={payload,digest:pq.toHex(m),signature:pq.toHex(sig),publicKey:pq.toHex(keys.publicKey),algorithm:'ML-DSA-65',request}
 if(!verifyReceipt(receipt))throw Error('验签失败')
 try{
 const chain=Number(await rpc('eth_chainId'))
 if(chain!==196)throw Error()
 const height=await rpc('eth_blockNumber')
 const result=await rpc('eth_call',[request,height])
 if(pq.decodeOutput(result))return {...receipt,chain,height:Number(height),result}
 }catch{}
 return receipt
}
