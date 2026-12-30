import test from 'node:test'
import assert from 'node:assert/strict'
import {encode} from './anchor.js'
import {seal} from './seal.js'
import {keccak256} from 'ethers'
test('capsule binds digest and signing key to SDK proof',async()=>{
 const r=await seal({checked:Date.now()},async()=>null)
 const a=encode(r)
 assert.ok(a.data.includes(r.request.data.slice(2)))
 assert.ok(a.record.endsWith(r.digest.slice(2)+keccak256(r.publicKey).slice(2)))
 assert.throws(()=>encode({...r,payload:r.payload+'!'}))
})
