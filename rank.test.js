import test from 'node:test'
import assert from 'node:assert/strict'
import { rank } from './rank.js'
test('rank keeps distinct mints, selects largest pool and excludes stale or missing volumes', () => {
  const rows = [
    { id: '0xAB', volume: 12 },
    { id: '0xab', volume: 5 },
    { id: 'A', volume: 7 },
    { id: 'a', volume: 15 },
    { id: 'x', volume: null },
    { id: 'z', volume: 19, directoryTime: 1 },
  ]
  assert.deepEqual(
    rank(rows).map((p) => p.id),
    ['a', '0xAB', 'A'],
  )
  assert.equal(rank(Array.from({ length: 41 }, (_, i) => ({ id: String(i), volume: i }))).length, 40)
})
test('discovery excludes base assets but retains memes quoted in stablecoins', () => {
  const coins = ['USDC', ' usdG ', 'USD₮0', 'xETH', 'xBTC', 'xSOL', 'wQQQx', 'wSPCXx', '量子猫', 'USDCAT']
  const rows = coins.map((symbol, i) => ({ id: String(i), symbol, name: symbol + ' / USDC', volume: 100 - i }))
  assert.deepEqual(rank(rows).map(p => p.symbol), ['量子猫', 'USDCAT'])
})

test('an OKX token image survives pool selection, without mixing hourly and daily volume',()=>{
 const [r]=rank([{id:'0xAA',volume:2,img:'a',volume1h:1},{id:'0xaa',volume:8}])
 assert.equal(r.img,'a')
 assert.equal(r.volume,8)
 assert.equal(r.volume1h,1)
})
