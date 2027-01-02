import {candidate,sample} from './radar.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {pad,buyback} from './fingerprint.js'
const token='0x'+'1'.repeat(40),actor='0x'+'2'.repeat(40)
const sink={address:token,topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',pad(actor),pad('0xdead')],data:pad('0x1')}
test('unknown transfer excludes removed, wrong mint, zero quantity and minting',()=>{
 for(const l of [{...sink,removed:true},{...sink,address:actor},{...sink,data:pad('0x0')},{...sink,topics:[sink.topics[0],pad('0x0'),pad('0xdead')]}])assert.equal(candidate(token,[l]),undefined)
 assert.equal(candidate(token,[sink]).category,'直接转入')
 assert.equal(candidate(token,[sink,sink]).category,'多笔转入')
 assert.equal(candidate(token,[{address:actor,topics:[buyback,pad(token),pad('0x0')]}]).category,'仅路由事件')
})
test('wallet transfer fingerprints the token at historical height only',async()=>{
 let stored
 await sample({query:(_,values)=>stored=values},async(method,[to,h])=>{assert.equal(h,'0x64');return to===actor?'0x':'0x01'},{token,height:100},[sink])
 assert.equal(stored[3],token)
 assert.match(stored[5],/代币代码/)
})
