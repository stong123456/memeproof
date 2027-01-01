import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePools } from './coverage.js'
import { rank, uniqueMarkets } from './rank.js'
test('market union preserves Solana case, merges X Layer pools, and ignores directory prices in rankings',()=>{
 const rows=[{id:'0xAB',volume:1},{id:'0xab',volume:3},{id:'M',volume:2},{id:'m',volume:4},{id:'x',volume:20,directoryTime:1}]
 assert.equal(uniqueMarkets(rows).length,4)
 assert.deepEqual(rank(rows).map(p=>p.volume),[4,3,2])
})
test('PumpSwap uses matching base metadata and cannot substitute a quote mint',()=>{
 const address='9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump',id='solana_'+address
 const page={data:[{attributes:{address,volume_usd:{h24:'123'}},relationships:{base_token:{data:{id}}}}],included:[{id,attributes:{address,symbol:'Fartcoin'}}]}
 assert.equal(parsePools(page,true)[0].volume,123)
 page.included[0].attributes.address='So11111111111111111111111111111111111111112'
 assert.deepEqual(parsePools(page,true),[])
})
