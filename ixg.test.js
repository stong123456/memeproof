import test from 'node:test'
import assert from 'node:assert/strict'
import {measure,ixg,ixgReport} from './ixg.js'
const pad=n=>BigInt(n).toString(16).padStart(64,'0')
const row=(i,side,n)=>({address:'0xe6962a9523ae386c231b195892f0c6cd478ae8ec',transactionHash:'0x'+pad(i),logIndex:'0x0',topics:['0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec','0x'+pad(ixg)],data:'0x'+[0,side,n,500,200,100].map(pad).join('')})
test('gross trades count once and reject unexpected fee rates',async()=>{
 const buy=row(1,1,10000)
 assert.deepEqual(await measure([buy,buy,row(2,0,9700)]),['20000','600','0',2,0,'0'])
 await assert.rejects(measure([row(3,0,5000)]))
})
test('0.4% is a fraction of gross volume, not total fees',async()=>{
 const report=p=>ixgReport({query:async()=>({rows:[{lo:1,hi:2,v:'100000',p,f:'3000',c:'2000',n:3,b:1}]})})
 assert.equal((await report('400')).ratio,0.4)
 assert.equal((await report('399')).met,false)
})
