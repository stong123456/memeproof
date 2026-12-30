import {AbiCoder,concat,hexlify,toUtf8Bytes,keccak256} from 'ethers'
import {verifyReceipt} from './seal.js'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {encodeVerifyInput,fromHex} from 'xlayer-pqc/ml-dsa'
import capsule from './capsule.json' with {type:'json'}
mkdirSync('.local/anchors',{recursive:true})
export function encode(r){
 if(!verifyReceipt(r))throw Error('证据签名不匹配')
 const proof=hexlify(encodeVerifyInput(fromHex(r.publicKey),fromHex(r.signature),fromHex(r.digest)))
 const data=concat([capsule.code,AbiCoder.defaultAbiCoder().encode(['bytes'],[proof])])
 return {data,record:concat(['0x00',toUtf8Bytes('MemeProof:v1'),r.digest,keccak256(r.publicKey)])}
}
export async function anchor(key,rpc){
 const [digest,hash]=key.split(':')
 if(!/^0x[0-9a-f]{64}$/.test(digest)||hash&&!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error('无效凭证')
 const r=JSON.parse(readFileSync('.local/receipts/'+digest+'.json','utf8'))
 if(r.digest!==digest||Number(await rpc('eth_chainId'))!==196)throw Error('网络或摘要不符')
 const {record,data}=encode(r)
 const file='.local/anchors/'+digest+'.json'
 const txid=hash||(existsSync(file)&&JSON.parse(readFileSync(file)).txid)
 if(txid){
 const receipt=await rpc('eth_getTransactionReceipt',[txid])
 if(!receipt)return {pending:true,txid}
 const addr=receipt.contractAddress
 if(receipt.status!=='0x1'||!addr||await rpc('eth_getCode',[addr,'latest'])!==record)throw Error('未匹配凭证合约')
 const tx=await rpc('eth_getTransactionByHash',[txid])
 if(tx.input!==data||tx.to!==null||BigInt(tx.value)!==0n)throw Error('交易内容不匹配')
 const result={txid,addr,block:Number(receipt.blockNumber),digest}
 writeFileSync(file,JSON.stringify(result))
 return result
 }
 const tx={data,value:'0x0'}
 const simulated=await rpc('eth_call',[tx,'latest'])
 if(simulated!==record)throw Error('模拟结果不匹配')
 const gas=await rpc('eth_estimateGas',[tx])
 const price=await rpc('eth_gasPrice')
 return {data,gas:Number(gas),estimate:(Number(gas)*Number(price)/1e18).toFixed(9),digest}
}
