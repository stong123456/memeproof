import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getAddressEncoder } from '@solana/addresses'
import { decodeStream, stream, assessLock } from './stream.js'
import { derive, mintProof, tokenPrograms, validAddress } from './solana.js'
import { deadlineOf, extract, evaluateClaim } from './claims.js'
import { verdict } from './verdict.mjs'
import { mentionsMint } from './announcements.js'
import { inspect } from './trace.js'

const mint = 'EMp9aqKkJug4gvFFVPzZEfCQz7cFBvZoSpxH4Xytpump'
const address = '6pUi61N8FRV8R3yFujnwF9wXXokiSye6tLv5k5E436CM'
const owner = [...tokenPrograms][0]
test('standard stream uses exact u64 amounts, correct escrow and a future irrevocable lock', async () => {
  const amount = 9007199254740993n
  const vault = await derive(stream, 'strm', address)
  const bytes = Buffer.alloc(1104)
  const encode = getAddressEncoder()
  for (const [offset, key] of [
    [49, address],
    [177, mint],
    [209, vault],
  ])
    bytes.set(encode.encode(key), offset)
  bytes.writeBigUInt64LE(2000000000n, 33)
  bytes.writeBigUInt64LE(amount, 417)
  bytes.writeBigUInt64LE(1900000000n, 441)
  const decode = () => decodeStream({ owner: stream, data: [bytes.toString('base64'), 'base64'] })
  const s = decode()
  assert.equal(s.mint, mint)
  assert.equal(s.deposit, amount)
  const info = { mint, state: 'initialized', tokenAmount: { amount: String(amount) } }
  const check = async (changes = {}, acct = {}) =>
    (
      await assessLock(
        { address, s: { ...s, ...changes } },
        { owner, data: { parsed: { type: 'account', info: { ...info, ...acct } } } },
        address,
        1800000000000,
      )
    ).confirmed
  assert.ok(await check())
  for (const changes of [
    { vault: mint },
    { revocable: true },
    { withdrawn: 1n },
    { closed: true },
    { cancelPending: true },
    { variableRate: true },
    { canceled: true },
    { cliff: 1 },
    { end: null },
  ])
    assert.equal(await check(changes), false)
  for (const acct of [
    { mint: address },
    { tokenAmount: { amount: String(amount - 1n) } },
    { delegate: address },
  ])
    assert.equal(await check({}, acct), false)
  bytes[457] = 1
  assert.equal(decode().revocable, true)
  assert.equal(decodeStream({ owner, data: [bytes.toString('base64'), 'base64'] }), null)
})
test('mint evidence requires a finalized initialized SPL mint shape and both fields', () => {
  const data = {
    owner,
    data: {
      parsed: { type: 'mint', info: { isInitialized: true, mintAuthority: null, freezeAuthority: address } },
    },
  }
  const proof = (value, slot = 100) => mintProof({ context: { slot }, value })
  assert.deepEqual(proof(data), { slot: 100, mint: null, freeze: address })
  assert.throws(() => proof(data, 0))
  assert.throws(() => proof({ ...data, owner: mint }))
  delete data.data.parsed.info.mintAuthority
  assert.throws(() => proof(data))
  assert.equal(validAddress('1'.repeat(33)), false)
})
test('reject questions, negatives, ambiguous dates and normalized invalid dates', () => {
  for (const phrase of [
    '明天锁仓？',
    '没有销毁代币。',
    '是否已锁仓',
    'We won’t burn tokens',
    '24/7 support. News later.',
  ])
    assert.deepEqual(extract(phrase), [])
  assert.equal(deadlineOf('by 2024-02-29T05:06Z'), Date.parse('2024-02-29T05:06Z'))
  for (const phrase of [
    'by 2025-02-29T12:12Z',
    'by 2025-01-01T24:00Z',
    'by 2026-01-01T00:00Z and by 2027-01-01T00:00Z',
  ])
    assert.equal(deadlineOf(phrase), null)
  const claim = extract('Mint authority revoked')[0]
  assert.equal(evaluateClaim(claim, { slot: -1, mint: null }, 0).status, '待核实')
  assert.equal(
    verdict({ verifiedSource: true, deadline: 9, now: 11, metAt: 8, confirmedMiss: true }),
    '争议中',
  )
})
test('transaction success and explicit mint boundaries are required for attribution', () => {
  assert.equal(mentionsMint('Coin: ' + mint + '!', mint), true)
  assert.equal(mentionsMint(mint + 'X', mint), false)
  assert.equal(inspect({ meta: {}, transaction: { signatures: ['s'] } }, mint, address, 's'), null)
})

test('public market data cannot substitute another chain, address or invalid price', async () => {
  const { pumpCoin, marketNumber, pair } = await import('./providers.js')
  const coin = {
    mint,
    symbol: 'COIN',
    name: 'Test',
    creator: address,
    chain_id: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  }
  assert.equal(pumpCoin(coin).id, mint)
  for (const fields of [
    { creator: null },
    { chain_id: 'unknown' },
    { nsfw: true },
    { symbol: [] },
    { description: {} },
  ])
    assert.equal(pumpCoin({ ...coin, ...fields }), null)
  for (const value of [null, -1, 'Infinity', {}, false, '']) assert.equal(marketNumber(value), null)
  assert.equal(marketNumber('0'), 0)
  assert.equal(pair({ chainId: 'other', baseToken: { address: mint, symbol: 'COIN' } }), null)
})

test('token holdings require the correct owner, mint and exact quantities', async () => {
  const { tokenHoldings } = await import('./solana.js')
  const info = { owner: address, mint, tokenAmount: { amount: '9007199254740993', decimals: 6 } }
  const row = { pubkey: mint, account: { owner, data: { parsed: { type: 'account', info } } } }
  const balances = (value) => tokenHoldings({ context: { slot: 123 }, value }, mint, address)
  assert.equal(balances([row]).raw, '9007199254740993')
  assert.throws(() => balances([row, row]))
  info.owner = mint
  assert.throws(() => balances([row]))
  info.owner = address
  info.tokenAmount.amount = '0.1'
  assert.throws(() => balances([row]))
})

test('a creator token lock is not evidence of a liquidity lock', async () => {
  const { correlate } = await import('./statement.js')
  const social = { posts: [{ mentionsMint: true, claims: extract('LP locked.') }] }
  correlate(social, { locks: { items: [{ confirmed: true, fromCreator: true }] } })
  assert.equal(social.posts[0].claims[0].result, '待核实')
})
