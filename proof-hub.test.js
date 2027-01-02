import { parseEther } from 'ethers'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import original from './public/ixg.json' with { type: 'json' }
import { badges, checkIxg, compareCopy, eventsFor, validateVersions, diffText, ixgId } from './proof-model.js'
import { canPublish, candidateVersions, share } from './proof-cache.js'
import { signSnapshot, signerInfo } from './seal.js'
import { route } from './http.js'
import { screen } from './screens.js'
import { eventKey, usage, summarizeDeployments } from './transparency.js'
import { score } from './intelligence.js'
import { pool } from './cloud.js'
const pin = signerInfo.fingerprint
const data = {
  kind: 'statement',
  chain: 196,
  token: ixgId,
  description: 'old',
  checked: 17,
  profileRead: true,
  claims: [],
}
test('lab checks pinned signed original, edits only a local copy and never infers full delivery', () => {
  const s = checkIxg(original)
  assert.equal(s.token, ixgId)
  assert.equal(s.ratio.met, false)
  assert.equal(
    Number((parseEther(s.ratio.paid) * 100000000n) / parseEther(s.ratio.volume)) / 1000000,
    s.ratio.ratio,
  )
  assert.equal(compareCopy(original, '0.4').match, true)
  assert.equal(compareCopy(original, '0.8').match, false)
  assert.equal(compareCopy(original, 'NaN'), null)
  assert.throws(() => checkIxg({ ...original, payload: original.payload.replace('0.4%', '0.8%') }))
  assert.equal(checkIxg(original).claims[0].status, '待核实')
  const events = eventsFor(s)
  assert.ok(events.length > 3)
  assert.ok(events.slice(1).every((r, i) => r.time <= events[i].time))
  const tx = events.filter((e) => e.txid)
  assert.equal(tx.length, new Set(tx.map((e) => e.txid)).size)
})
test('separate write routes and malformed inputs are rejected', () => {
  assert.equal(screen('#lab').page, '验证实验室')
  assert.equal(screen('#proof?q=' + original.digest).page, '公开凭证')
  assert.equal(route('GET', '/shared').error, 400)
  assert.equal(route('GET', '/pulse').error, 405)
  assert.equal(route('GET', '/story?q=' + ixgId).name, 'story')
  assert.equal(route('GET', '/shared?q=' + original.digest).name, 'shared')
  assert.equal(route('POST', '/shared?q=' + original.digest).error, 400)
  assert.equal(route('GET', '/story?q=invalid').error, 400)
})
test('version history ignores missing sources, unrelated addresses, identical text and stale observations', () => {
  const files = candidateVersions(data, [])
  for (const change of [
    { profileRead: false, checked: 40, description: 'changed' },
    { checked: 18, description: '' },
    { checked: 18 },
    { checked: 15, description: 'changed' },
  ])
    assert.equal(candidateVersions({ ...data, ...change }, files), files)
  const more = candidateVersions({ ...data, description: 'new', checked: 18 }, files)
  const list = validateVersions(more, ixgId, pin)
  assert.throws(() =>
    validateVersions([signSnapshot({ ...list[0].s, previous: list[1].digest })], ixgId, pin),
  )
  assert.throws(() => validateVersions([signSnapshot({ ...list[1].s, previous: null })], ixgId, pin))
  assert.throws(() =>
    validateVersions([...files, signSnapshot({ ...list[1].s, checked: list[0].s.checked })], ixgId, pin),
  )
  assert.equal(validateVersions(more.slice(1), ixgId, pin).length, 1)
  assert.equal(list.length, 2)
  assert.equal(list[1].s.previous, list[0].digest)
  assert.equal(list[1].s.version, 2)
  assert.throws(() => validateVersions(more.slice().reverse(), ixgId, pin))
  assert.throws(() => validateVersions(more, ixgId.replace('8', '7'), pin))
  assert.throws(() =>
    validateVersions([...files, signSnapshot({ ...list[1].s, previous: null })], ixgId, pin),
  )
  assert.deepEqual(diffText('🐤 80%', '🐤 20%'), ['🐤 ', '8', '2', '0%'])
})
test('versioned Pump.fun observations distinguish an empty description from absent data', () => {
  const mint = '1'.repeat(32)
  const files = candidateVersions(
    {
      mint,
      kind: 'statement',
      checked: 300,
      description: '',
      observed: { first: 251 },
      history: [
        { seen: 222, text: 'other' },
        { seen: 111, text: 'before' },
      ],
    },
    [],
  )
  assert.deepEqual(
    validateVersions(files, mint, pin).map((x) => x.s.description),
    ['before', 'other', ''],
  )
})
test('only the authenticated passport owner may publish, and no private fields enter the report', () => {
  const account = createHash('sha256')
    .update('wallet:196:' + ixgId)
    .digest('hex')
  const stats = score([{ digest: 'abc', result: { status: 'hit' }, reason: 'secret-text', checked: 44 }])
  const f = signSnapshot({ kind: 'passport', account, ...stats })
  assert.equal(f.payload.includes('secret-text'), false)
  assert.equal(canPublish(f, ixgId), true)
  assert.equal(canPublish(f, null), false)
  assert.equal(canPublish(f, '0x' + 'c'.repeat(40)), false)
  assert.equal(canPublish(signSnapshot({ ...data, section: 'wallets' }), ixgId), false)
  assert.equal(canPublish(signSnapshot({ kind: 'alerts' }), ixgId), false)
  assert.throws(() => canPublish({ ...f, payload: f.payload + ' ' }, ixgId))
  assert.deepEqual(badges({ kind: 'passport', ...stats }), ['First Verdict'])
})
test(
  'public links require explicit consent, strip unsigned extras and expire',
  { skip: !!pool },
  async (t) => {
    const f = signSnapshot(data)
    const req = () =>
      Object.assign(Readable.from([Buffer.from(JSON.stringify({ ...f, extra: 'private' }))]), {
        headers: { 'content-type': 'application/json', 'x-memeproof-share': 'public' },
        method: 'POST',
      })
    let response
    const send = (code, value) => {
      response = { code, value }
    }
    const no = req()
    delete no.headers['x-memeproof-share']
    await share(no, send)
    assert.equal(response.code, 403)
    await share(req(), send)
    assert.equal(response.code, 200)
    await share({ method: 'GET' }, send, f.digest)
    assert.equal(response.value.extra, undefined)
    assert.equal(response.value.digest, f.digest)
    const future = Date.now() + 31 * 86400000
    t.mock.method(Date, 'now', () => future)
    await share({ method: 'GET' }, send, f.digest)
    assert.equal(response.code, 404)
  },
)
test('visitors are opt-in browsers and returning browsers are intersected by UTC day', () => {
  const visits = [
    ['a', 1],
    ['a', 2],
    ['b', 1],
  ].map(([x, d]) => ({ cache_key: eventKey('visit', x.repeat(36), d), data: 3 }))
  const u = usage([...visits, { cache_key: eventKey('verify', null, 2), data: 5 }], 2)
  assert.deepEqual([u.visits, u.prior, u.returns, u.verify], [1, 2, 1, 5])
  assert.ok(!eventKey('login', ixgId).includes(ixgId))
  assert.throws(() => eventKey('other'))
})
test('deployment fees require a successful matching transaction receipt and deduplicate senders', () => {
  const anchor = { txid: '0x' + 'c'.repeat(64), addr: ixgId, block: 123 }
  const receipt = {
    transactionHash: anchor.txid,
    contractAddress: ixgId,
    blockNumber: '0x7b',
    status: '0x1',
    from: ixgId,
    gasUsed: '0xff',
    effectiveGasPrice: '0x10',
  }
  assert.deepEqual(summarizeDeployments([{ anchor, receipt }]), { gasWei: '4080', deployers: 1, receipts: 1 })
  assert.throws(() => summarizeDeployments([{ anchor, receipt: { ...receipt, status: '0x0' } }]))
  assert.throws(() => summarizeDeployments([{ anchor, receipt: { ...receipt, blockNumber: '0x1' } }]))
})
