import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaults,
  readFilters,
  radarHash,
  selectRows,
  radarRows,
  enrich,
  walletRows,
} from './discovery-model.js'
import { marketChange, poolActivity, pair, loadTakeovers } from './providers.js'
import { screen, pageFeeds } from './screens.js'
import { signSnapshot, signerInfo } from './seal.js'

const x = '0x' + 'ab'.repeat(20),
  upper = x.toUpperCase(),
  sol = 'A'.repeat(32),
  other = sol.toLowerCase()
const token = (id) => ({ id, symbol: 'Cat' })
const proof = { addr: x, block: 123, token: upper, txid: '0x' + 'a'.repeat(64), symbol: 'Cat' }
const select = (rows, params, now) =>
  selectRows(rows, { ...defaults, ...params }, now).result.map((p) => p.id)

test('radar links retain public filters only and reject unsupported filters', () => {
  const filters = {
    ...defaults,
    lens: 'proofs',
    chain: 'x',
    sort: 'liquidity',
    liquidity: 10000,
    minCap: 1000,
    q: 'Cat #1 & ฿',
    dir: 'asc',
    mode: 'cards',
  }
  const hash = radarHash({ ...filters, wallet: x, picks: [sol] })
  assert.deepEqual(readFilters(hash), filters)
  assert.ok(!hash.includes(x) && !hash.includes(sol))
  assert.equal(screen(hash).page, '发现')
  assert.ok(pageFeeds('发现').includes('wallets'))
  assert.equal(radarHash(defaults), '#radar')
  assert.deepEqual(
    readFilters('#radar?sort=constructor&lens=__proto__&liquidity=7&minCap=-1&chain=abc&mode=raw&dir=both'),
    defaults,
  )
  assert.equal(readFilters('#radar?q=' + 'z'.repeat(200)).q.length, 90)
})
test('same symbols remain distinct and addresses preserve Solana case', () => {
  const rows = radarRows(
    {
      pump: [token(sol), { ...token(other), live: true }],
      x: [token(x)],
      claims: { feed: [{ ...token(sol), claims: [{ quote: 'promise' }] }] },
      library: [proof],
    },
    {},
    [token(upper)],
    { board: [{ mint: x, symbol: 'Cat' }] },
  )
  assert.equal(rows.length, 3)
  for (const lens of ['saved', 'proofs', 'moves']) assert.deepEqual(select(rows, { lens }), [x])
  assert.deepEqual(select(rows, { q: upper }), [x])
  assert.deepEqual(select(rows, { q: '$CAT', chain: 'x' }), [x])
  assert.deepEqual(select(rows, { lens: 'claims' }), [sol])
  assert.deepEqual(select(rows, { q: other }), [other])
  assert.deepEqual(select(rows, { lens: 'live', chain: 'sol' }), [other])
})
test('only indexed deployments with usable addresses, tx and block get links', () => {
  const invalid = [
    null,
    { ...proof, addr: '' },
    { ...proof, block: 0 },
    { ...proof, txid: x },
    { ...proof, token: 'invalid' },
  ]
  assert.deepEqual(radarRows({ library: invalid }, {}, []), [])
  assert.deepEqual(radarRows({ library: [proof], pump: [token(sol)] }, { library: true, pump: true }, []), [])
})
test('pool window ignores future dates, exact cutoff and directory entries, without summing pools', () => {
  const now = 1800000000000
  const rows = radarRows(
    {
      coverage: {
        rows: [
          { ...token(x), volume: 10, created: now - 1, buys: 12, sells: 3 },
          { ...token(upper), volume: 3, created: now - 500, buys: 18, sells: 5 },
          { ...token(sol), created: now - 86400000 },
          { ...token(other), created: now + 1 },
          { ...token('B'.repeat(32)), directoryTime: now, created: now },
        ],
      },
    },
    {},
    [],
  )
  assert.equal(rows.length, 3)
  assert.deepEqual(select(rows, { lens: 'fresh' }, now), [x])
  assert.equal(rows.find((p) => p.id === x).trades, 15)
  assert.equal(rows.find((p) => p.id === sol).trades, null)
})
test('capitalization and liquidity cutoffs combine, unknowns sort last either way', () => {
  const rows = radarRows(
    { x: [{ ...token(x), cap: 0 }, { ...token(sol), cap: 2000, liquidity: 1000 }, token(other)] },
    {},
    [],
  )
  assert.deepEqual(select(rows, { sort: 'cap', dir: 'asc' }), [x, sol, other])
  assert.deepEqual(select(rows, { sort: 'cap' }), [sol, x, other])
  assert.deepEqual(select(rows, { minCap: 1000, liquidity: 1000 }), [sol])
  assert.deepEqual(select(rows, { minCap: 1000, liquidity: 10000 }), [])
  assert.equal(rows[0].id, x)
})
test('signed percentage changes preserve zero and drops from both providers', () => {
  for (const val of [null, '', '   ', false, NaN, Infinity, -101, '-3.5%'])
    assert.equal(marketChange(val), null)
  const p = poolActivity({ price_change_percentage: { h1: '-3.5', h24: '0' }, volume_usd: { h1: '13' } })
  assert.equal(p.change1h, -3.5)
  assert.equal(p.change24h, 0)
  assert.equal(p.volume1h, 13)
  const d = pair({
    chainId: 'solana',
    baseToken: { address: '1'.repeat(32), symbol: 'AAA' },
    priceChange: { h1: -100, h24: 12 },
    volume: { h1: '3' },
  })
  assert.equal(d.change1h, -100)
  assert.equal(d.change24h, 12)
  assert.equal(d.volume1h, 3)
})
test('quotes expire and cannot overwrite reported pool liquidity or a real zero', () => {
  const now = 1800000000000
  const quote = { at: now, liquidity: 90, volume: 123, price: 0.02, changes: [-1, 3, 4, 5] }
  const p = enrich({ volume: 0, poolLiquidity: 0 }, quote, now)
  assert.equal(p.volume, 0)
  assert.equal(p.liquidity, 0)
  assert.equal(p.change1h, 3)
  assert.equal(p.change24h, 5)
  assert.equal(enrich({}, quote, now).liquidity, 90)
  assert.equal(enrich({}, quote, now + 180001).price, undefined)
  assert.equal(enrich({}, quote, now - 60001).price, undefined)
})
test('only accept signed, pinned X Layer global wallet boards', () => {
  const snapshot = {
    kind: 'statement',
    section: 'wallets',
    chain: 196,
    token: '',
    board: [{ mint: x, symbol: 'Cat', total: '0.12', tags: ['集体卖出'], sales: [] }],
  }
  const receipt = signSnapshot(snapshot)
  const pin = signerInfo.fingerprint
  assert.deepEqual(walletRows(receipt, pin).board, snapshot.board)
  assert.throws(() => walletRows(receipt, ''))
  assert.throws(() => walletRows(receipt, proof.txid))
  assert.throws(() => walletRows({ ...receipt, payload: receipt.payload + ' ' }, pin))
  for (const override of [
    { chain: 1 },
    { token: x },
    { section: 'other' },
    { board: [{}] },
    { kind: 'alerts' },
  ])
    assert.throws(() => walletRows(signSnapshot({ ...snapshot, ...override }), pin))
})

test('CTO Watch preserves the newest valid Solana claim without a quote and never invents market data', async () => {
  const tokenAddress = 'EMp9aqKkJug4gvFFVPzZEfCQz7cFBvZoSpxH4Xytpump'
  const row = { tokenAddress, chainId: 'solana', claimDate: '2026-12-30T10:40:00Z', description: 'newest' }
  const feed = [
    { ...row, claimDate: '2026-12-29T10:40:00Z' },
    row,
    { ...row, chainId: 'ethereum' },
    { ...row, claimDate: 'invalid' },
  ]
  for (const lookup of [
    async () => {
      throw Error('quotes offline')
    },
    async () => null,
    async () => [],
  ]) {
    const rows = await loadTakeovers((path) => (path.startsWith('community-') ? feed : lookup()))
    assert.equal(rows.length, 1)
    assert.equal(rows[0].id, tokenAddress)
    assert.equal(rows[0].claim, Date.parse(row.claimDate))
    assert.equal(rows[0].description, 'newest')
    assert.equal(rows[0].cap, undefined)
    assert.equal(rows[0].volume, undefined)
  }
  const [enriched] = await loadTakeovers((path) =>
    path.startsWith('community-')
      ? feed
      : [{ chainId: 'solana', baseToken: { address: tokenAddress, symbol: 'TOKEN' }, marketCap: 120 }],
  )
  assert.equal(enriched.cap, 120)
  assert.equal(enriched.claim, Date.parse(row.claimDate))
})

test('an unavailable CTO claim feed stays distinguishable from zero claims', async () => {
  await assert.rejects(
    loadTakeovers(async () => {
      throw Error('offline')
    }),
  )
  await assert.rejects(loadTakeovers(async () => ({})))
  assert.deepEqual(await loadTakeovers(async () => []), [])
})
