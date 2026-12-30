import { inspectReceipt } from './receipt.js'
import { deployment, matchDeployment, simulateDeployment } from './capsule.js'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
mkdirSync('.local/anchors', { recursive: true })
export function encode(r) {
  return deployment(r, inspectReceipt(r).request)
}
export async function anchor(key, rpc) {
  const [digest, hash] = key.split(':')
  if (!/^0x[0-9a-f]{64}$/.test(digest) || (hash && !/^0x[0-9a-fA-F]{64}$/.test(hash))) throw Error('无效凭证')
  const r = JSON.parse(readFileSync('.local/receipts/' + digest + '.json', 'utf8'))
  if (r.digest !== digest || Number(await rpc('eth_chainId')) !== 196) throw Error('网络或摘要不符')
  const { record, data } = encode(r)
  const file = '.local/anchors/' + digest + '.json'
  const txid = hash || (existsSync(file) && JSON.parse(readFileSync(file)).txid)
  if (txid) {
    const result = { ...(await matchDeployment(txid, { record, data }, rpc)), digest }
    if (result.pending) return result
    writeFileSync(file, JSON.stringify(result))
    return result
  }
  return { ...(await simulateDeployment({ data, record }, rpc)), digest }
}
