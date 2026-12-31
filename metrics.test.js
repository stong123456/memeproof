import test from 'node:test'
import assert from 'node:assert/strict'
import { featured, coverage } from './metrics.js'
import { inspectReceipt } from './receipt.js'
import { route } from './http.js'
test('stats distinguish missing samples and count distinct creators', () => {
  assert.equal(coverage({ checked: 0, feed: [] }).projects, null)
  const s = coverage({
    checked: 1,
    feed: [
      { creator: 'a', claims: [1, 2] },
      { creator: 'a', claims: [3] },
    ],
  })
  assert.deepEqual([s.creators, s.claims, s.projects], [1, 3, 2])
  assert.equal(route('GET', '/stats').name, 'stats')
  assert.equal(route('POST', '/stats').error, 405)
})
test('public mainnet specimen matches signed production snapshot', () => {
  const { snapshot, fingerprint } = inspectReceipt(featured)
  assert.equal(fingerprint, '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9')
  assert.equal(snapshot.kind, 'dna')
  assert.equal(snapshot.projects[0].mint, '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump')
  assert.equal(snapshot.projects.length, 30)
})
import { cat } from './metrics.js'
test('X Layer specimen links correct token and issuance evidence', () => {
  const { snapshot: s, fingerprint } = inspectReceipt(cat)
  assert.equal(fingerprint, inspectReceipt(featured).fingerprint)
  assert.equal(s.chain, 196)
  assert.equal(s.token, '0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb')
  assert.equal(s.creation.height, 79260470)
  assert.ok(s.pair.assets.some((a) => a.token.toLowerCase() === s.token))
  assert.equal(s.creation.mintLog, true)
  assert.equal(s.supply, '1000000000.0')
})
