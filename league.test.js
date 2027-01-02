import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createLeague, curveAddress, outcome, readCurve, sampleCurves, windowMs } from './league.js'
import { inspectReceipt } from './receipt.js'
import { passport } from './passport.js'

const mint = 'EMp9aqKkJug4gvFFVPzZEfCQz7cFBvZoSpxH4Xytpump'
const address = '6pUi61N8FRV8R3yFujnwF9wXXokiSye6tLv5k5E436CM'
const epoch = 1798639620000
function curve(complete) {
  const bytes = Buffer.alloc(206)
  bytes.set([23, 183, 248, 55, 96, 216, 172, 96])
  bytes[48] = complete
  return { owner: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', data: [bytes.toString('base64'), 'base64'] }
}
function setup() {
  const db = new DatabaseSync(':memory:')
  const state = { slot: 12, complete: false, time: epoch, now: epoch + 1000, lookups: 0 }
  const rpc = async (method, params) => {
    if (state.down) throw Error('offline')
    if (method === 'getBlockTime') {
      assert.deepEqual(params, [state.slot])
      return state.time / 1000
    }
    assert.equal(method, 'getMultipleAccounts')
    assert.deepEqual(params, [[address], { encoding: 'base64', commitment: 'finalized' }])
    state.lookups++
    return { value: [state.missing ? null : curve(Number(state.complete))], context: { slot: state.slot } }
  }
  const restart = () =>
    createLeague(db, {
      projects: async () => [{ id: mint, symbol: 'MOCK', complete: false }],
      rpc,
      now: () => state.now,
    })
  return { state, restart, league: restart(), rpc, db }
}

test('derive the corresponding Pump.fun PDA and require a recognized account', async () => {
  assert.equal(await curveAddress(mint), address)
  assert.equal(readCurve(curve(0)), false)
  assert.equal(readCurve(curve(1)), true)
  for (const data of [
    null,
    curve(2),
    { ...curve(0), owner: mint },
    { ...curve(0), executable: true },
    { ...curve(1), data: [Buffer.alloc(206).toString('base64'), 'base64'] },
    { ...curve(0), data: ['', 'base64'] },
  ])
    assert.equal(readCurve(data), null)
})

test('the deadline is inclusive, incomplete or stale samples cannot settle early', () => {
  const pick = { start: { slot: 1, address }, checked: 100, deadline: 200, choice: true }
  const sample = { address, slot: 2, complete: true, time: 200 }
  assert.equal(outcome(pick, sample), 'hit')
  assert.equal(outcome(pick, { ...sample, time: 201 }), 'unknown')
  assert.equal(outcome(pick, { ...sample, complete: false }), 'miss')
  for (const patch of [
    { slot: 1 },
    { time: 99 },
    { address: mint },
    { complete: null },
    { complete: false, time: 199 },
  ])
    assert.equal(outcome(pick, { ...sample, ...patch }), null)
})

test('refuse stale, unknown, closed or malformed entries without signing', async () => {
  const { league, state, rpc } = setup()
  await assert.rejects(league.submit('a', mint, 'false'))
  await assert.rejects(league.submit('a', address, true))
  state.complete = true
  await assert.rejects(league.submit('a', mint, true))
  state.complete = false
  state.missing = true
  await assert.rejects(league.submit('a', mint, false))
  state.missing = false
  state.now += 92000
  await assert.rejects(league.submit('a', mint, false))
  state.time = null
  await assert.rejects(sampleCurves([mint], rpc))
  assert.deepEqual(league.list('a'), [])
})

test('one pick per browser and mint, independent signed receipts survive service restart', async () => {
  const { league, state, restart } = setup()
  const concurrent = await Promise.allSettled([
    league.submit('a', mint, true),
    league.submit('a', mint, true),
  ])
  assert.equal(concurrent.filter((r) => r.status === 'fulfilled').length, 1)
  assert.deepEqual(league.list('b'), [])
  assert.throws(() => league.receipt('b', mint, 'pick'))
  const before = league.receipt('a', mint, 'pick')
  const initial = inspectReceipt(before).snapshot
  assert.equal(initial.deadline - initial.checked, windowMs)
  assert.equal(initial.start.complete, false)
  assert.equal(initial.kind, 'league-pick')
  await league.submit('b', mint, false)
  const after = restart()
  state.down = true
  await assert.rejects(after.tick())
  assert.equal(after.list('a')[0].result, null)
  Object.assign(state, { down: false, complete: true, time: epoch + 60000, now: epoch + 63000, slot: 15 })
  const previous = state.lookups
  await Promise.all([after.tick(), after.tick()])
  assert.equal(state.lookups - previous, 1)
  const result = inspectReceipt(after.receipt('a', mint, 'result')).snapshot
  assert.equal(result.prediction, before.digest)
  assert.equal(result.status, 'hit')
  assert.equal(after.list('b')[0].result.status, 'miss')
  state.time = epoch + windowMs + 4000
  await after.tick()
  assert.equal(after.list('a')[0].result.status, 'hit')
  assert.throws(() => after.receipt('a', mint, 'constructor'))
})

test('no score for an ambiguous late completion, confirmed negative can settle', async () => {
  for (const complete of [false, true]) {
    const { league, state } = setup()
    await league.submit('a', mint, false)
    Object.assign(state, { complete, time: epoch + windowMs + 2000, now: epoch + windowMs + 2500, slot: 99 })
    await league.tick()
    const rows = league.list('a')
    assert.equal(rows[0].result.status, complete ? 'unknown' : 'hit')
    assert.equal(passport(rows).accuracy, complete ? '—' : '100%')
  }
})

test('passport uses only settled samples in submission order', () => {
  const rows = ['hit', null, 'unknown', 'hit', 'miss', 'hit'].map((status) => ({
    result: status && { status },
  }))
  assert.deepEqual(passport(rows), { scored: 4, hits: 3, streak: 2, accuracy: '75%', pending: 1 })
  assert.equal(passport([]).accuracy, '—')
})

test('inconsistent stored judgment cannot produce a signed result', async () => {
  const { league, state, db } = setup()
  await league.submit('a', mint, true)
  const pick = league.receipt('a', mint, 'pick')
  pick.payload = pick.payload.replace('"choice":true', '"choice":false')
  db.prepare('UPDATE picks SET pick=?').run(JSON.stringify(pick))
  Object.assign(state, { complete: true, time: epoch + 60000, now: epoch + 63000, slot: 15 })
  await league.tick()
  assert.throws(() => league.receipt('a', mint, 'pick'))
  assert.throws(() => league.receipt('a', mint, 'result'))
})

test('passport input verifies both stored files and binds them to the mint before scoring', async () => {
  const { league, state, db } = setup()
  await league.submit('a', mint, true)
  Object.assign(state, { complete: true, time: epoch + 60000, now: epoch + 63000, slot: 15 })
  await league.tick()
  const result = league.receipt('a', mint, 'result')
  assert.equal(league.list('a')[0].result.status, 'hit')
  db.prepare('UPDATE picks SET result=?').run(
    JSON.stringify({ ...result, payload: result.payload.replace('"hit"', '"miss"') }),
  )
  assert.throws(() => league.list('a'))
  db.prepare('UPDATE picks SET result=?,mint=?').run(JSON.stringify(result), address)
  assert.throws(() => league.list('a'))
})

test('a result cannot certify an altered original, even when the stored digest is untouched', async () => {
  const { league, state, db } = setup()
  await league.submit('a', mint, true)
  Object.assign(state, { complete: true, time: epoch + 60000, now: epoch + 63000, slot: 15 })
  await league.tick()
  const pick = league.receipt('a', mint, 'pick')
  pick.payload = pick.payload.replace('"choice":true', '"choice":false')
  db.prepare('UPDATE picks SET pick=?').run(JSON.stringify(pick))
  assert.throws(() => league.receipt('a', mint, 'result'))
  assert.throws(() => league.list('a'))
})
