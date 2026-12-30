import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changes, inbox, score } from './intelligence.js'
import { signSnapshot } from './seal.js'
import { inspectReceipt } from './receipt.js'
test('compare observations, deduplicate transfers and keep overdue evidence separate', () => {
  const s = {
    checked: 100,
    claims: [{ quote: 'test', kind: 'lock', deadline: 200 }],
    social: { posts: [] },
    wallet: { txs: [{ signature: 'x', delta: '-1', signed: true }] },
  }
  const a = changes(null, s)
  assert.equal(a.events.length, 2)
  const b = changes(a, s)
  assert.equal(b.events.length, 2)
  assert.equal(inbox([], [], [{ body: b, mint: 'x' }], 150).length, 3)
  assert.equal(inbox([], [], [{ body: b, mint: 'x' }], 201).length, 2)
  assert.equal(changes(a, { ...s, claims: [] }).events[0].title, '简介已移除或改写')
})
test('passport excludes unresolved outcomes and does not include reasons', () => {
  const stats = score(
    ['hit', 'miss', 'unknown', null].map((status) => ({
      choice: false,
      checked: Date.now(),
      result: status && { status },
      reason: 'private',
    })),
  )
  assert.equal(stats.negative, 2)
  assert.equal(stats.avoided, 1)
  assert.equal(stats.recent.accuracy, '50%')
  for (const kind of ['dna', 'passport', 'alerts']) {
    const r = signSnapshot({ ...stats, kind })
    assert.equal(inspectReceipt(r).snapshot.kind, kind)
    assert.ok(!r.payload.includes('private'))
    assert.throws(() => inspectReceipt({ ...r, payload: r.payload + ' ' }))
  }
})
