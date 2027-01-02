import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { apiHandler, clientAddress, createLimiter, route } from './http.js'
import { readText } from './network.js'
import { storeText, loadText, loadRecords } from './storage.js'
import { projectLink, safeLink } from './links.js'
import { requestDeployment } from './wallet.js'
import { portableAnchor } from './anchor.js'
import { inspectReceipt, proofFields, checkFingerprint } from './receipt.js'
import { deployment } from './capsule.js'
import { signSnapshot } from './seal.js'
import example from './public/example.json' with { type: 'json' }

const { record, data } = deployment(example, example.request)
const simulation = { digest: example.digest, data }
const from = '0x' + 'a'.repeat(40)
const txid = '0x' + 'b'.repeat(64)
const mint = JSON.parse(example.payload).mint

function wallet({
  chains = ['0xc4', '0xc4'],
  output = record,
  accounts = [from],
  balance = '0x10000000000000',
  gas = '0x40000',
  price = '0x1312d01',
  current = accounts,
} = {}) {
  const calls = []
  return {
    calls,
    async request({ method, params }) {
      calls.push({ method, params })
      if (method === 'eth_chainId') return chains.shift()
      if (method === 'eth_requestAccounts') return accounts
      if (method === 'eth_getBalance') return balance
      if (method === 'eth_getBlockByNumber') return { baseFeePerGas: '0x1312d00', gasLimit: '0x1c9c380' }
      if (method === 'eth_gasPrice') return price
      if (method === 'eth_estimateGas') return gas
      if (method === 'eth_accounts') return current
      if (method === 'eth_call') return output
      if (method === 'eth_sendTransaction') return txid
      assert.fail('Unexpected wallet method')
    },
  }
}
test('wallet uses only locally reconstructed creation data with zero transfer', async () => {
  const w = wallet()
  assert.equal(await requestDeployment(w, example, { ...simulation, to: from, value: '1' }), txid)
  assert.deepEqual(w.calls.at(-1), {
    method: 'eth_sendTransaction',
    params: [
      {
        from,
        chainId: '0xc4',
        data,
        value: '0x0',
        gas: '0x40000',
        maxFeePerGas: '0x1312d01',
        maxPriorityFeePerGas: '0x1',
      },
    ],
  })
})
test('wallet rejects inconsistent data, switched chain, wrong pin or failed simulation before sending', async () => {
  for (const [opts, sim, pin] of [
    [{}, { ...simulation, data: '0x' }],
    [{}, simulation, txid],
    [{ chains: ['0x1'] }],
    [{ chains: ['0xc4', '0x1'] }],
    [{ output: '0x' }],
    [{ accounts: [] }],
    [{ current: [] }],
    [{ gas: '0x0' }],
    [{ gas: '0xffffffffff' }],
    [{ gas: 'bad' }],
    [{ balance: '0x0' }],
    [{ balance: '0x1' }],
  ]) {
    const w = wallet(opts)
    await assert.rejects(requestDeployment(w, example, sim || simulation, pin))
    assert.equal(
      w.calls.some((c) => c.method === 'eth_sendTransaction'),
      false,
    )
  }
})
test('portable simulation needs no stored file and uses integer gas arithmetic', async () => {
  const fresh = signSnapshot({ mint })
  const capsule = deployment(fresh, fresh.request)
  const responses = {
    eth_chainId: '0xc4',
    eth_call: capsule.record,
    eth_estimateGas: '0x1',
    eth_gasPrice: '0x1',
  }
  const a = await portableAnchor(proofFields(fresh), async (method) => responses[method])
  assert.equal(a.estimate, '0.000000000000000001')
  assert.equal(a.data, capsule.data)
  await assert.rejects(portableAnchor({ ...proofFields(fresh), data: '0x' }, async () => 1))
})
test('stable signer survives restart without exposing secret material', () => {
  const seed = randomBytes(32).toString('hex')
  const run = () =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          "import {signerInfo} from './seal.js';console.log(JSON.stringify(signerInfo))",
        ],
        { env: { ...process.env, MEMEPROOF_SIGNING_SEED_HEX: seed } },
      ),
    )
  const info = run()
  assert.equal(info.ephemeral, false)
  assert.deepEqual(info, run())
  assert.deepEqual(Object.keys(info).sort(), ['algorithm', 'ephemeral', 'fingerprint'])
  assert.ok(checkFingerprint(info.fingerprint, info.fingerprint))
  assert.throws(() => checkFingerprint(info.fingerprint, inspectReceipt(example).fingerprint))
})
test('only canonical routes accept validated ids and signatures', () => {
  assert.equal(route('GET', '/statement?q=' + mint).q, mint)
  assert.equal(route('GET', '/report?q=' + mint + ':' + JSON.parse(example.payload).creation).name, 'report')
  for (const [method, raw] of [
    ['GET', '/statement'],
    ['GET', '/report?q=' + mint + ':bad'],
    ['POST', '/league?q=1'],
    ['GET', '/claims?q=' + mint + '&q=' + mint],
    ['GET', '/stored?q=test'],
    ['POST', '/proof'],
    ['GET', '/archive?q=invalid'],
    ['GET', '/league?mint=' + mint + '&kind=none'],
    ['GET', '/events?q=' + mint + ':-2'],
    ['GET', '/unknown'],
  ]) {
    assert.ok(route(method, raw).error)
  }
  assert.equal(route('POST', '/anchor').name, 'anchor')
})
test('bounded concurrency is released once; proxy headers require explicit trust', () => {
  const req = { socket: { remoteAddress: '127.0.0.1' }, headers: { 'cf-connecting-ip': '192.0.2.4' } }
  assert.equal(clientAddress(req), '127.0.0.1')
  assert.equal(clientAddress(req, true), '192.0.2.4')
  let clock = 0
  const acquire = createLimiter({ limit: 2, maxPeers: 2, concurrency: 1, now: () => clock })
  const release = acquire('a', 2)
  assert.equal(acquire('b', 1), null)
  release()
  release()
  assert.equal(acquire('a', 1), null)
  const done = acquire('b', 1)
  assert.equal(acquire('b', 1), null)
  done()
  assert.equal(acquire('c', 1), null)
  clock = 60000
  acquire('a', 1)()
})
test('public HTTP surface isolates local data and redacts provider failures', async (t) => {
  const internal = () => {
    throw Error('internal storage details')
  }
  const server = createServer(apiHandler({ api: internal, league: internal, recheck: internal }))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const get = (path, options) => fetch('http://127.0.0.1:' + server.address().port + path, options)
  assert.deepEqual(await (await get('/watch')).json(), { localOnly: true, rows: [] })
  assert.deepEqual(await (await get('/archive')).json(), [])
  assert.equal((await get('/archive?q=' + example.digest)).status, 404)
  assert.equal((await get('/anchor?q=' + example.digest)).status, 404)
  assert.equal((await get('/league', { method: 'POST', body: 'a'.repeat(513) })).status, 413)
  const failure = await get('/pump')
  assert.equal(failure.status, 502)
  assert.equal(failure.headers.get('cache-control'), 'no-store')
  assert.doesNotMatch(await failure.text(), /internal/)
})
test('external bodies, links and missing browser storage fail safely', async () => {
  assert.equal(await readText(new Response('ok'), 2), 'ok')
  await assert.rejects(readText(new Response('中文'), 4))
  await assert.rejects(readText(new Response('{}', { status: 429 }), 10))
  assert.equal(safeLink('http://example.com'), false)
  assert.equal(safeLink('https://name@example.com'), false)
  assert.equal(projectLink('https://pump.fun.example.com/'), false)
  assert.equal(projectLink('https://pump.fun/coin/' + mint), true)
  assert.equal(loadText('missing'), null)
  assert.deepEqual(loadRecords('saved', []), [])
  assert.equal(storeText('test', 'not saved'), false)
})

test('archive and monitor access require explicit local mode and a loopback connection', async () => {
  for (const [local, remoteAddress, allowed] of [
    [false, '127.0.0.1', false],
    [true, '192.0.2.25', false],
    [true, '::1', true],
    [true, '127.0.0.1', true],
  ]) {
    const handle = apiHandler({
      local,
      api: (name, q, useLocal) => ({ name, useLocal }),
      recheck: (req, res) => res.end(JSON.stringify({ portable: true })),
    })
    async function request(method, url) {
      const req = { method, url, headers: { 'cf-connecting-ip': '127.0.0.1' }, socket: { remoteAddress } }
      const res = {
        setHeader() {},
        end(data) {
          this.data = JSON.parse(data)
        },
      }
      await handle(req, res)
      return res
    }
    for (const path of ['archive', 'anchor']) {
      const result = await request('GET', '/' + path + '?q=' + example.digest)
      assert.equal(result.statusCode, allowed ? 200 : 404)
    }
    assert.equal((await request('GET', '/report?q=' + mint)).data.useLocal, allowed)
    assert.equal((await request('POST', '/anchor')).data.portable, true)
  }
})
test('wallet uses live estimates without fixed gas, markups or static fee caps', async () => {
  for (const [gas, price] of [
    ['0x41001', '0x1312d11'],
    ['0x84002', '0x1322d01'],
  ]) {
    const w = wallet({ gas, price })
    await requestDeployment(w, example, simulation)
    const [sent] = w.calls.at(-1).params
    assert.equal(sent.gas, gas)
    assert.equal(sent.maxFeePerGas, price)
    assert.equal(BigInt(sent.maxPriorityFeePerGas), BigInt(price) - 0x1312d00n)
  }
})
test('market traffic cannot exhaust wallet session and logout capacity', async () => {
  const handle = apiHandler({ api: () => ({}) })
  const origin =
    process.env.MEMEPROOF_ORIGIN ||
    (process.env.RENDER_SERVICE_ID || process.env.RENDER === 'true'
      ? 'https://memeproof.fun'
      : 'http://localhost')
  async function send(url, method = 'GET') {
    const req = {
      url,
      method,
      headers: { host: new URL(origin).host, origin, 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() {
        yield Buffer.from('{"action":"logout"}')
      },
    }
    const res = { setHeader() {}, end() {} }
    await handle(req, res)
    return res.statusCode
  }
  for (let i = 0; i < 20; i++) assert.equal(await send('/report?q=' + mint), 200)
  assert.equal(await send('/report?q=' + mint), 429)
  assert.equal(await send('/auth'), 200)
  assert.equal(await send('/auth', 'POST'), 200)
})
