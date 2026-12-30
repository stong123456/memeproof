import test from 'node:test'
import assert from 'node:assert/strict'
import {extract,evaluateClaim} from './claims.js'
const check=(s,o)=>evaluateClaim(extract(s)[0],o,Date.parse('2026-12-30T10:00Z'))
test('never infer completion from unrelated permissions',()=>{
 for(const s of ['75% supply locked','We will burn 1000 tokens','80% of creator fees go into the pool','我们将上线网站'])assert.equal(check(s,{slot:20,mint:null}).status,'待核实')
})
test('no affirmative attribution from negatives or questions',()=>{
 for(const s of ['We will not burn 100','If we burn 100','不会销毁','Locked?','Users can burn tokens','24/7 customer service'])assert.equal(extract(s).length,0)
})
test('revoke only for correct null field',()=>{
 assert.equal(check('Mint authority revoked',{slot:99,mint:null}).status,'状态已核实')
 assert.equal(check('Freeze authority revoked',{slot:99,mint:null}).status,'待核实')
 assert.equal(check('Mint authority revoked',{mint:null}).status,'待核实')
 assert.equal(check('增发权限已撤销',{slot:99,mint:'wallet'}).status,'待核实')
})
test('no retrospective timing or compound promises',()=>{
 assert.equal(check('Mint authority revoked by 2025-01-01T00:00Z',{slot:1,mint:null}).status,'部分佐证')
 assert.equal(check('Mint authority revoked and 75% locked',{slot:1,mint:null}).status,'待核实')
 assert.equal(check('We will burn 100 by 2025-01-01T00:00Z',{}).status,'到期待核实')
})
test('live samples never prove continuity',()=>{
 assert.equal(check('24/7 live on Pump.fun',{live:true}).status,'部分佐证')
 assert.equal(check('24/7 live on Pump.fun',{}).status,'待核实')
})
