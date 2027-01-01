import test from 'node:test'
import assert from 'node:assert/strict'
import {parseBars} from './candles.js'
import {reputation} from './reputation.js'
import {route} from './http.js'
const id='0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb'
test('hourly bars reject mismatched base, bad highs, duplicates and unsupported periods',()=>{
 const bar=[1700000000,3,5,1,4,20]
 const data={meta:{base:{address:id}},data:{attributes:{ohlcv_list:[bar,bar,[1600000000,3,2,1,4,20]]}}}
 assert.deepEqual(parseBars(data,id),[bar])
 assert.throws(()=>parseBars(data,'other'))
 assert.equal(route('GET','/candles?q='+id+':hour').name,'candles')
 assert.equal(route('GET','/candles?q='+id+':week').error,400)
})
test('unknown structure, insufficient evidence and state checks cannot imply delivery',()=>{
 const q={top10:25,liquidity:1000000,holders:10000}
 const c=['按期完成','逾期完成','未达标'].map((status,i)=>({status,quote:String(i)}))
 assert.equal(reputation(q).structure,90)
 assert.equal(reputation(q,[c[0],c[0],{quote:'2',status:'状态已核实'}]).score,null)
 assert.equal(reputation({...q,top10:null},c).score,null)
 assert.equal(reputation(q,c).score,66)
 assert.equal(reputation(q,[...c,{...c[0],status:'未达标'}]).score,null)
})
