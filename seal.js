import { pool } from './cloud.js'
import { sha256 } from 'ethers'
import * as pq from 'xlayer-pqc/ml-dsa'
import { domain, hashText, inspectReceipt, checkMainnet } from './receipt.js'

function signer() {
  const value = process.env.MEMEPROOF_SIGNING_SEED_HEX
  if (value === undefined) return pq.generate()
  if (!/^[a-f0-9]{64}$/i.test(value)) throw Error('签名密钥配置不正确')
  const seed = Buffer.from(value, 'hex')
  try {
    return pq.keygenFromSeed(seed)
  } finally {
    seed.fill(0)
  }
}
const keys = signer()
export const signerInfo = Object.freeze({
  algorithm: 'ML-DSA-65',
  fingerprint: sha256(keys.publicKey),
  ephemeral: process.env.MEMEPROOF_SIGNING_SEED_HEX === undefined,
})

export function verifyReceipt(receipt) {
  try {
    inspectReceipt(receipt)
    return true
  } catch {
    return false
  }
}

export function signSnapshot(snapshot) {
  const payload = JSON.stringify({ domain, ...snapshot })
  const digest = hashText(payload)
  const msg = pq.fromHex(digest)
  const sig = pq.sign(keys.secretKey, msg)
  const request = pq.ethCallRequest(pq.encodeVerifyInput(keys.publicKey, sig, msg))
  const receipt = {
    payload,
    digest,
    signature: pq.toHex(sig),
    publicKey: pq.toHex(keys.publicKey),
    algorithm: 'ML-DSA-65',
    request,
  }
  inspectReceipt(receipt)
  if (pool && process.env.RENDER_SERVICE_ID)
    pool
      .query('insert into mp.issued(digest,kind) values($1,$2) on conflict do nothing', [
        digest,
        snapshot.kind || 'report',
      ])
      .catch(() => console.warn('签发计数暂不可用'))
  return receipt
}

export async function seal(snapshot, rpc) {
  const receipt = signSnapshot(snapshot)
  try {
    return { ...receipt, ...(await checkMainnet(receipt.request, rpc)) }
  } catch {
    return receipt
  }
}
