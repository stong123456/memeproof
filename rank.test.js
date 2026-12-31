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
  assert.equal(rank(Array.from({ length: 20 }, (_, i) => ({ id: String(i), volume: i }))).length, 10)
})
