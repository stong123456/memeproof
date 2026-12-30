import { registerAnchor, stored } from './metrics.js'
import { saveJson } from './files.js'
import { inspectReceipt, buildRequest } from './receipt.js'
import { deployment, matchDeployment, simulateDeployment } from './capsule.js'
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
mkdirSync('.local/anchors', { recursive: true })
export function encode(r) {
  return deployment(r, inspectReceipt(r).request)
}
export async function anchor(key, rpc) {
  if (!/^0x[0-9a-f]{64}(:0x[0-9A-Fa-f]{64})?$/.test(key)) throw Error('无效凭证')
  const [digest, hash] = key.split(':')
  const r = JSON.parse(readFileSync('.local/receipts/' + digest + '.json', 'utf8'))
  if (r.digest !== digest || Number(await rpc('eth_chainId')) !== 196) throw Error('网络或摘要不符')
  return resolveAnchor(digest, hash, encode(r), rpc)
}

// No report or server-side session is required for a portable proof.
export async function portableAnchor(proof, rpc) {
  if (
    !proof ||
    Object.keys(proof).some((k) => !['digest', 'publicKey', 'signature', 'txid'].includes(k)) ||
    (proof.txid !== undefined && (typeof proof.txid !== 'string' || !/^0x[0-9a-f]{64}$/i.test(proof.txid)))
  )
    throw Error('无效凭证')
  const request = buildRequest(proof)
  if (Number(await rpc('eth_chainId')) !== 196) throw Error('网络不符')
  return resolveAnchor(proof.digest, proof.txid, deployment(proof, request), rpc)
}
async function resolveAnchor(digest, hash, { data, record }, rpc) {
  const file = '.local/anchors/' + digest + '.json'
  const txid =
    hash || (await stored(digest))?.txid || (existsSync(file) && JSON.parse(readFileSync(file)).txid)
  if (txid) {
    const result = { ...(await matchDeployment(txid, { record, data }, rpc)), digest }
    if (result.pending) return result
    await registerAnchor(digest, result)
    if (!existsSync(file)) saveJson(file, result)
    return result
  }
  return { ...(await simulateDeployment({ data, record }, rpc)), digest }
}
