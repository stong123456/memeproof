import test from 'node:test'
import assert from 'node:assert/strict'
import {scan,candidates} from './universe.js'
import {observation} from './layer.js'
const id='0x'+'a'.repeat(40)
test('merged catalog filters non-X Layer assets and stablecoins',()=>{
 const a={id,chain:'X Layer',symbol:'DOG'}
 assert.deepEqual(candidates([a,a,{...a,id:id.replaceAll('a','c'),symbol:'USDC'},{...a,id:id.replaceAll('a','d'),chain:'PumpSwap'}]),[{id,symbol:'DOG'}])
})
test('burn discovery ignores removed, duplicate, zero amount, mint and out of range logs',async()=>{
 const txid='0x'+'b'.repeat(64)
 const result=await scan(async(_, [q])=>{
 const topics=[q.topics[0],'0x'+id.slice(2).padStart(64,'0'),q.topics[2][0]]
 const l={topics,transactionHash:txid,blockNumber:901,address:id,data:txid}
 return [l,l,{...l,removed:true},{...l,blockNumber:1},{...l,data:topics[2]},{...l,topics:[topics[0],topics[2],topics[2]]}]
 },1000)
 assert.deepEqual(result.hits,[{id,txid,height:901}])
 const s={claims:[],checked:1,records:[{txid,facts:[{kind:'销毁',amount:'25',method:'Transfer'}]}]}
 const a=observation(null,s)
 assert.equal(observation(a,s).events.length,a.events.length)
 assert.equal(a.claims.length,0)
})
