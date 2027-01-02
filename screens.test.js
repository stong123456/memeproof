import { test } from 'node:test'
import assert from 'node:assert/strict'
import { screen, paths, boards, pageFeeds } from './screens.js'
import { specimens, issuer, verifiedBlock } from './specimens.js'
import { cat, featured } from './metrics.js'
import { inspectReceipt } from './receipt.js'
import { route } from './http.js'

test('navigation, rankings and existing submission links open the relevant view', () => {
  for (const [page, slug] of Object.entries(paths)) assert.equal(screen('#' + slug).page, page)
  for (const board of Object.keys(boards)) assert.deepEqual(screen('#' + board), { page: '榜单', board })
  for (const name of ['cat', 'fartcoin', 'mainnet']) assert.equal(screen('#' + name).page, '存证库')
  assert.equal(screen('#stats').page, '数据覆盖率')
  assert.equal(screen('#constructor').page, '首页')
  assert.deepEqual(pageFeeds('存证库'), [])
  assert.deepEqual(pageFeeds('榜单', 'activity'), [])
  assert.ok(pageFeeds('榜单', 'heat').includes('okx'))
  assert.ok(pageFeeds('首页').includes('claims'))
})
test('both homepage examples require the correct signed file, chain, tx, address and block', () => {
  for (const [index, file] of [cat, featured].entries()) {
    const item = specimens[index]
    const { fingerprint, snapshot } = inspectReceipt(file)
    assert.equal(fingerprint, issuer)
    assert.equal(file.digest, item.digest)
    assert.equal(snapshot.kind, item.kind)
    const response = {
      chain: 196,
      result: '0x' + '1'.padStart(64, '0'),
      height: item.block + 1,
      anchor: item,
    }
    assert.equal(route('GET', '/transaction?q=' + item.txid).name, 'transaction')
    assert.equal(verifiedBlock(response, item), item.block + 1)
    for (const override of [
      { chain: 1 },
      { result: '0x' + '0'.repeat(64) },
      { anchor: { ...item, pending: true } },
      { height: item.block - 1 },
      { anchor: null },
      { anchor: { ...item, txid: file.digest } },
      { anchor: { ...item, block: 1 } },
      { anchor: { ...item, addr: '0x0' } },
    ])
      assert.throws(() => verifiedBlock({ ...response, ...override }, item))
  }
  assert.equal(route('GET', '/transaction?q=bad').error, 400)
  assert.equal(route('POST', '/transaction').error, 405)
})

test('uploaded proof recheck distinguishes pending, mismatched and unsolicited transactions', () => {
  const item = specimens[0],
    expected = { txid: item.txid }
  const data = { chain: 196, height: item.block, result: '0x' + '1'.padStart(64, '0') }
  const pending = { ...data, anchor: { ...expected, pending: true } }
  assert.equal(verifiedBlock(data), item.block)
  assert.equal(verifiedBlock(pending, expected), item.block)
  assert.equal(verifiedBlock({ ...data, anchor: item }, expected), item.block)
  assert.throws(() => verifiedBlock(pending))
  assert.throws(() => verifiedBlock(pending, specimens[1]))
  assert.throws(() => verifiedBlock({ ...data, anchor: { ...item, block: 0 } }, expected))
  assert.throws(() => verifiedBlock({ ...data, anchor: { ...item, pending: true } }, expected))
  assert.throws(() => verifiedBlock({ ...data, height: '100' }))
})
