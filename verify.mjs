import {readFileSync} from 'node:fs'
import {verifyReceipt} from './seal.js'
import * as pq from 'xlayer-pqc/ml-dsa'
const receipt=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(!verifyReceipt(receipt))throw Error('签名或内容不匹配')
const request=pq.ethCallRequest(pq.encodeVerifyInput(pq.fromHex(receipt.publicKey),pq.fromHex(receipt.signature),pq.fromHex(receipt.digest)))
if(JSON.stringify(request)!==JSON.stringify(receipt.request))throw Error('请求字段不匹配')
const result=await fetch('https://rpc.xlayer.tech',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[request,'latest']})})
if(!pq.decodeOutput((await result.json()).result))throw Error('主网复验失败')
console.log('签名与快照一致，X Layer 只读复验通过',receipt.digest)
