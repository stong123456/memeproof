import { checkGame } from './settlement.js'
// Shared by the browser, CLI and signer. Never trust RPC metadata from a file.
import { sha256, toUtf8Bytes } from 'ethers'
import * as pq from 'xlayer-pqc/ml-dsa'

export const domain = 'memeproof.fun/evidence/v1'
export const maxBytes = 2 * 1024 * 1024
export const hashText = (text) => sha256(toUtf8Bytes(text))
export const proofFields = ({ digest, publicKey, signature }) => ({ digest, publicKey, signature })

function bytes(hex, size) {
  if (typeof hex !== 'string' || hex.length !== 2 + 2 * size || !/^0x[0-9a-f]+$/.test(hex))
    throw Error('凭证字段的长度或编码有误')
  return pq.fromHex(hex, size)
}

export function buildRequest({ publicKey, signature, digest }) {
  const key = bytes(publicKey, pq.PK_LEN)
  const sig = bytes(signature, pq.SIG_LEN)
  const msg = bytes(digest, 32)
  if (!pq.verify(key, msg, sig)) throw Error('ML-DSA-65 签名不匹配')
  return pq.ethCallRequest(pq.encodeVerifyInput(key, sig, msg))
}

export function inspectReceipt(receipt) {
  if (receipt?.algorithm !== 'ML-DSA-65' || typeof receipt.payload !== 'string')
    throw Error('请选择 MemeProof 的 ML-DSA-65 凭证')
  if (receipt.payload.length > maxBytes || toUtf8Bytes(receipt.payload).length > maxBytes - 22000)
    throw Error('签名内容过大')
  if (hashText(receipt.payload) !== receipt.digest) throw Error('内容摘要不匹配，快照可能已被修改')
  const snapshot = JSON.parse(receipt.payload)
  if (snapshot?.domain !== domain) throw Error('无法识别的凭证版本')
  if (
    snapshot.kind !== undefined &&
    !['native', 'dna', 'passport', 'alerts', 'statement', 'league-pick', 'league-result'].includes(
      snapshot.kind,
    )
  )
    throw Error('不支持的凭证类型')
  if (
    snapshot.claims != null &&
    (!Array.isArray(snapshot.claims) ||
      snapshot.claims.some(
        (c) =>
          !c ||
          typeof c !== 'object' ||
          [c.quote, c.status, c.kind].some((t) => t != null && typeof t !== 'string'),
      ))
  )
    throw Error('声明格式不正确')
  if (['league-pick', 'league-result'].includes(snapshot.kind)) checkGame(snapshot, hashText)
  const request = buildRequest(receipt)
  if (
    receipt.request?.to !== request.to ||
    receipt.request.data !== request.data ||
    Object.keys(receipt.request).length !== 2
  )
    throw Error('预编译请求与签名不符')
  return { snapshot, request, fingerprint: sha256(receipt.publicKey) }
}

export async function checkMainnet(request, rpc) {
  const chain = parseChain(await rpc('eth_chainId'))
  if (chain !== 196) throw Error('节点未连接 X Layer 主网')
  const height = await rpc('eth_blockNumber')
  if (!/^0x[0-9a-f]+$/i.test(height) || !Number.isSafeInteger(Number(height)) || Number(height) <= 0)
    throw Error('区块高度无效')
  const result = await rpc('eth_call', [request, height])
  if (!pq.decodeOutput(result)) throw Error('主网预编译未通过验签')
  return { chain, height: Number(height), result }
}

export function checkFingerprint(actual, expected) {
  if (expected === undefined || expected === '') return false
  if (
    typeof expected !== 'string' ||
    !/^0x[0-9a-f]{64}$/i.test(expected) ||
    actual !== expected.toLowerCase()
  )
    throw Error('签名公钥与预设指纹不一致')
  return true
}

function parseChain(value) {
  return typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number(value) : NaN
}
