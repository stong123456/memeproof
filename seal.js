import * as pq from 'xlayer-pqc/ml-dsa'
import { domain, hashText, inspectReceipt, checkMainnet } from './receipt.js'

const keys = pq.generate()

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
