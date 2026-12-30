import test from 'node:test'
import assert from 'node:assert/strict'
import {inspect} from './trace.js'
import {seal,verifyReceipt} from './seal.js'
import {account} from './announcements.js'
const burn={programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',parsed:{type:'burnChecked',info:{account:'ata',mint:'coin',authority:'owner',tokenAmount:{amount:'9007199254740993'}}}}
const tx={meta:{err:null,preTokenBalances:[{mint:'coin',owner:'owner',accountIndex:1,uiTokenAmount:{amount:'9007199254740993'}}],innerInstructions:[{instructions:[burn]}]},transaction:{signatures:['sig'],message:{accountKeys:[{pubkey:'owner',signer:true},{pubkey:'ata'}],instructions:[]}}}
test('SPL internal burn, exact integer, correct mint and signer',()=>{
 const a=inspect(tx,'coin','owner','sig')
 assert.equal(a.delta,'-9007199254740993')
 assert.ok(a.burns[0].attributed)
 assert.equal(inspect(tx,'other','owner','sig').burns.length,0)
 assert.equal(inspect(tx,'coin','other','sig').burns[0].attributed,false)
 assert.equal(inspect({...tx,meta:{err:{}}},'coin','owner','sig'),null)
 assert.equal(inspect(tx,'coin','owner','other'),null)
})
test('X link parsing',()=>{
 assert.equal(account('https://x.com/i/spaces/abc'),undefined)
 assert.equal(account('https://x.com.evil.org/test'),undefined)
 assert.equal(account('https://x.com/test/status/12345678901?s=20').handle,'test')
})
test('offline ML-DSA, edited data, no false mainnet badge',async()=>{
 const r=await seal({mint:'mint'},async()=>null)
 assert.equal(r.chain,undefined)
 assert.ok(verifyReceipt(r))
 assert.ok(!verifyReceipt({...r,payload:r.payload+' '}))
})
