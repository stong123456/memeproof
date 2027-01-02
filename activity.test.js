import test from 'node:test'
import assert from 'node:assert/strict'
import {activity} from './activity.js'
const e=(seller,height,mint='x')=>({mint,height,born:100,seller,txid:seller+height,net:'0.1'})
test('clusters require three distinct same-token sellers and exact boundaries',()=>{
 const list=[e('a',340),e('b',390),e('c',400),e('a',340)]
 const [g]=activity(list,[{mint:'x',height:700}],800)
 assert.equal(g.total,'0.3')
 assert.equal(g.tags.length,3)
 assert.equal(activity([e('a',339),...list.slice(1,3)],[{mint:'y',height:401}],800)[0].tags.length,1)
 assert.equal(activity([e('a',402),e('a',403),e('b',404)],[{mint:'x',height:705}],800)[0].tags.length,0)
 assert.equal(activity(list,[],90000).length,0)
})
