import test from 'node:test'
import assert from 'node:assert/strict'
import {aggregate} from './buybacks.js'
const mint='0x'+'a'.repeat(40)
const tx=i=>({token:mint,mechanism:true,buyback:true,status:'链路已核实',txid:'0x'+String(i).padStart(64,'0'),blockHash:'0x'+'b'.repeat(64),block:i,at:i,kind:'手续费回购转黑洞',amount:'123456789.000000000000000001',input:'0.1'})
const run=claims=>aggregate([{mint,body:{symbol:'TEST',claims}}])
test('deduplicate receipts, preserve exact sums, separate wallet spending',()=>{
 const rows=run([tx(1),tx(1),tx(2),{...tx(3),buyback:false,status:'仅转入已核实',accounted:true,kind:'兑换后转黑洞',walletPaid:'3'}])
 assert.equal(rows.length,2)
 assert.equal(rows[0].paid,'0.2')
 assert.equal(rows[0].amount,'246913578.000000000000000002')
 assert.equal(rows[0].rows[0].block,2)
 assert.equal(rows[1].paid,null)
})
test('legacy quote, malformed and unrelated receipts',()=>{
 const legacy={...tx(4),input:undefined,amount:undefined,quote:'支出 0.23 OKB · 回购并转入黑洞 13.4 枚'}
 assert.equal(run([legacy])[0].paid,'0.23')
 assert.equal(run([{...tx(1),token:'other'},{...tx(2),txid:'fake'},{...tx(3),input:'NaN'}]).length,0)
})
