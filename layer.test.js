import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePromises,judge,observation,inspectState} from './layer.js'
import {reputation} from './reputation.js'
import {aggregate} from './samples.js'
import {inbox} from './intelligence.js'
import {route} from './http.js'
const source='https://x.com/demo/status/123456789012345'
const mint='0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb'
test('X Layer conditions require deadline, attributable evidence and correct historical state',()=>{
 const claims=parsePromises('We will renounce ownership by 2027-01-03T00:00Z.\nTotal supply at most 100.1 by 2027-01-03T00:00Z.\nWe will unpause the contract by 2027-01-03T00:00Z.',source,true)
 assert.equal(claims.length,3)
 const state={height:10,owner:'0x'+'0'.repeat(40),resume:false,supply:'100.100000000000000001',time:claims[0].deadline,deadlineBlock:claims[0].deadline}
 const final=claims.map(c=>judge({...c,published:1,firstSeen:1},state))
 assert.deepEqual(final.map(c=>c.status),['按期完成','未达标','按期完成'])
 assert.equal(reputation({holders:50,liquidity:1200,top10:30},final).delivery,67)
 assert.equal(judge({...claims[0],linked:false},state).status,'状态已核实')
 assert.equal(judge(claims[0],null).status,'待核实')
 assert.equal(parsePromises('We will not renounce ownership.',source).length,0)
 assert.equal(route('GET','/layer?q='+mint).name,'layer')
 assert.equal(route('GET','/layer?q=invalid').error,400)
})
test('conditional fee descriptions do not generate verdicts, inbox preserves X Layer source',()=>{
 const claims=parsePromises('Launch against any stock, keep up to 70% of the fees.',source)
 assert.equal(judge(claims[0],{height:1}).status,'待核实')
 const s={source,checked:1,claims,profileRead:true}
 const a=observation(null,s)
 const b=observation(a,{...s,checked:2})
 assert.equal(b.events.length,a.events.length)
 const changed=observation(b,{...s,checked:3,claims:[{...claims[0],deadline:100,status:'状态已核实'}]})
 assert.match(changed.events[0].title,/核验更新/)
 const events=inbox([{id:mint}],[],[{mint,body:{claims:[{...claims[0],deadline:100}]}}],50)
 assert.equal(events[0].source,source)
})
test('deadline lookup checks adjacent blocks and treats unreadable fields as unknown',async()=>{
 const state=await inspectState(mint,async(m,p)=>{
 if(m==='eth_chainId')return '0xc4'
 if(m==='eth_blockNumber')return '0x80'
 if(m==='eth_call')throw Error()
 const n=Number(p[0]);return {number:p[0],timestamp:n+1,hash:String(n),parentHash:String(n-1)}
 },50000)
 assert.equal(state.height,49)
 assert.equal(state.supply,null)
})
test('sample candles preserve gaps and never invent volume',()=>{
 assert.deepEqual(aggregate([[3600000,4],[3650000,3],[3700000,5],[10800000,6]],'hour'),[[3600,4,5,3,5,null],[10800,6,6,6,6,null]])
})
