import test from 'node:test'
import assert from 'node:assert/strict'
import {edge,paths,linkExit} from './wallet-network.js'
import {manager,pad} from './fingerprint.js'
const a='0x'+'1'.repeat(40),b='0x'+'2'.repeat(40),c='0x'+'3'.repeat(40)
const row={topics:['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',pad(a),pad(b)],data:pad('0x10'),address:c,transactionHash:'t',logIndex:'0x2',blockNumber:'0x10'}
test('rejects pool, removed, self and zero transfers',()=>{
 assert.equal(edge(row).qty,'16')
 for(const dst of [a,manager,'0xdead','0x0'])assert.ok(!edge({...row,topics:[row.topics[0],pad(a),pad(dst)]}))
 assert.ok(!edge({...row,removed:true}))
 assert.ok(!edge({...row,data:pad('0x0')}))
})
test('ordered one and two hop funding, no reverse time, same tx or cycle',()=>{
 const first=edge(row),second={...first,src:b,dst:c,height:17,txid:'b'}
 const routes=paths(a,[second,first,{...second,dst:a},{...second,txid:'t'}])
 assert.equal(routes.length,2)
 const exit={seller:c,height:18,idx:1,txid:'sale'}
 assert.equal(linkExit(routes,exit).length,2)
 assert.equal(linkExit(routes,{...exit,seller:b}).length,1)
 assert.ok(!linkExit(routes,{...exit,height:17}))
 assert.ok(!linkExit(routes,{...exit,txid:'b'}))
 assert.ok(!linkExit(routes,{...exit,height:100000}))
})
