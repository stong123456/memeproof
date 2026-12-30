import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validProfile } from './cloud.js'
import { route } from './http.js'

test('wallet profiles accept supported addresses and reject invalid notes and extra fields', () => {
  const id = '0x' + '1'.repeat(40)
  const note = { id, at: 1, text: '承诺', date: '2027-01-01', url: 'https://example.org' }
  const data = { revision: 0, saved: [{ id, symbol: 'TEST' }], notes: [note] }
  assert.ok(validProfile(data))
  for (const patch of [
    { revision: -1 },
    { saved: [{ id, symbol: 'X', extra: true }] },
    { notes: [{ ...note, url: 'javascript:void(0)' }] },
    { notes: [{ ...note, text: 'x'.repeat(301) }] },
  ])
    assert.ok(!validProfile({ ...data, ...patch }))
  assert.equal(route('POST', '/sync?player=other').error, 400)
})
