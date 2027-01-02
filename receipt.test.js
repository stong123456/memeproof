import test from 'node:test'
import assert from 'node:assert/strict'
import example from './public/example.json' with { type: 'json' }
import { inspectReceipt, proofFields } from './receipt.js'
import { signSnapshot } from './seal.js'
import { recheck } from './recheck.js'
import { deployment, simulateDeployment } from './capsule.js'
import { statement, reportSource } from './statement.js'

const proof = proofFields(example)
const txid = '0x' + 'a'.repeat(64)
const addr = '0x' + 'b'.repeat(40)
const success = '0x' + '0'.repeat(63) + '1'
const capsule = deployment(proof, example.request)
const blockHash = '0x' + 'c'.repeat(64)
const transaction = { blockHash, blockNumber: '0x2', input: capsule.data, to: null, hash: txid, value: '0x0' }
const receipt = { blockHash, transactionHash: txid, status: '0x1', contractAddress: addr, blockNumber: '0x2' }
function mock(overrides = {}) {
  const calls = []
  const results = {
    eth_chainId: '0xc4',
    eth_blockNumber: '0x3',
    eth_call: success,
    eth_getTransactionReceipt: receipt,
    eth_getCode: capsule.record,
    eth_getBlockByNumber: { hash: blockHash, number: '0x2' },
    eth_getTransactionByHash: transaction,
    ...overrides,
  }
  return {
    calls,
    rpc: async (method, params) => {
      calls.push([method, params])
      assert.ok(Object.hasOwn(results, method))
      return results[method]
    },
  }
}

test('downloaded v1 fixture verifies independently of its outer RPC fields', async () => {
  const inspected = inspectReceipt({ ...example, chain: 1, height: 'fake', result: '0x' })
  assert.deepEqual(inspected.request, example.request)
  assert.equal(inspected.snapshot.claims[0].status, '待核实')
  const { rpc, calls } = mock()
  assert.deepEqual(await recheck(proof, rpc), { chain: 196, height: 3, result: success })
  assert.deepEqual(calls.at(-1), ['eth_call', [example.request, '0x3']])
})

test('edited snapshot, malformed signature and untrusted calldata are rejected', () => {
  assert.throws(() => inspectReceipt({ ...example, payload: example.payload.replace('80%', '90%') }), /摘要/)
  assert.throws(() => inspectReceipt({ ...example, algorithm: 'none' }))
  assert.throws(() => inspectReceipt({ ...example, signature: '0x00' }))
  assert.throws(() => inspectReceipt({ ...example, request: { ...example.request, to: addr } }), /请求/)
  assert.throws(() => inspectReceipt({ ...example, request: { ...example.request, value: '0x1' } }))
  assert.throws(() => signSnapshot({ domain: 'other' }), /版本/)
})

test('refuse unexpected proof fields or invalid proof before contacting RPC', async () => {
  const { rpc, calls } = mock()
  for (const invalid of [
    { txid: 'fake' },
    { payload: 'test' },
    { request: example.request },
    { digest: txid },
  ])
    await assert.rejects(recheck({ ...proof, ...invalid }, rpc))
  assert.equal(calls.length, 0)
})

test('no mainnet confirmation on wrong network, missing height, rejected or missing result', async () => {
  for (const response of [
    { eth_chainId: '0x1' },
    { eth_blockNumber: null },
    { eth_call: '0x' },
    { eth_call: '0x' + '0'.repeat(64) },
  ])
    await assert.rejects(recheck(proof, mock(response).rpc))
})

test('independent deployment match checks exact input, code and receipt without saved files', async () => {
  const request = { ...proof, txid }
  const result = await recheck(request, mock().rpc)
  assert.deepEqual(result.anchor, { txid, addr, block: 2 })
  assert.equal((await recheck(request, mock({ eth_getTransactionReceipt: null }).rpc)).anchor.pending, true)
  for (const response of [
    { eth_getTransactionReceipt: { ...receipt, status: '0x0' } },
    { eth_getTransactionReceipt: { ...receipt, transactionHash: example.digest } },
    { eth_getCode: '0x00' },
    { eth_getBlockByNumber: { hash: txid, number: '0x2' } },
    { eth_getTransactionByHash: { ...transaction, input: '0x' } },
    { eth_getTransactionByHash: { ...transaction, value: '0x1' } },
  ])
    await assert.rejects(recheck(request, mock(response).rpc))
})

test('deployment dry run checks returned runtime and never broadcasts', async () => {
  const { rpc, calls } = mock({ eth_call: capsule.record, eth_estimateGas: '0x1234', eth_gasPrice: '0x100' })
  assert.equal((await simulateDeployment(capsule, rpc)).gas, 4660)
  assert.deepEqual(
    calls.map((c) => c[0]),
    ['eth_call', 'eth_estimateGas', 'eth_gasPrice'],
  )
  await assert.rejects(simulateDeployment(capsule, mock().rpc))
})

test('statement binds versions, while mismatched or stale reports omit verdicts', () => {
  const source = {
    id: 'mint',
    creator: 'creator',
    description: 'new',
    seen: 2,
    latest: 3,
    checked: 4,
    history: [{ text: 'old', seen: 1 }],
    claims: [{ status: '待核实' }],
  }
  const signed = signSnapshot(statement(source))
  assert.equal(inspectReceipt(signed).snapshot.history[0].text, 'old')
  assert.throws(() => inspectReceipt({ ...signed, payload: signed.payload.replace('old', 'other') }))
  assert.deepEqual(reportSource(source, source).claims, source.claims)
  for (const changes of [
    { description: 'different' },
    { creator: 'other' },
    { failed: true },
    { id: 'other' },
  ])
    assert.deepEqual(reportSource(source, { ...source, ...changes }).claims, [])
})

import { decodeDeployment, inspectPublic, matchesOriginal, readDeployment } from './public-proof.js'
test('transaction alone reconstructs the public proof, checks X Layer, and matches only the original file', async () => {
  const { rpc, calls } = mock()
  const record = inspectPublic(await readDeployment(txid, rpc), txid)
  assert.deepEqual(record.proof, proof)
  assert.equal(record.fingerprint, inspectReceipt(example).fingerprint)
  assert.equal(matchesOriginal(record, example), true)
  assert.equal(matchesOriginal(record, { ...example, digest: txid }), false)
  assert.equal(matchesOriginal(record, { ...example, signature: txid }), false)
  assert.equal(calls.filter(([method]) => method === 'eth_getTransactionByHash').length, 1)
  assert.throws(() => inspectPublic(record, example.digest))
  assert.throws(() => inspectPublic({ ...record, proof: { ...proof, digest: txid } }, txid))
})
test('public proof rejects unconfirmed deployment, noncanonical input, wrong chain or contract', async () => {
  assert.throws(() => decodeDeployment(capsule.data + '00'))
  assert.throws(() => decodeDeployment(capsule.data.slice(0, -2) + '01'))
  for (const changes of [
    { eth_getTransactionByHash: null },
    { eth_getTransactionReceipt: null },
    { eth_getCode: '0x00' },
    { eth_chainId: '0x1' },
    { eth_getTransactionByHash: { ...transaction, to: addr } },
  ])
    await assert.rejects(readDeployment(txid, mock(changes).rpc))
})
