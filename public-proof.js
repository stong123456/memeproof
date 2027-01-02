import { AbiCoder, getBytes, hexlify, sha256 } from 'ethers'
import { decodeVerifyInput, PK_LEN, SIG_LEN } from 'xlayer-pqc/ml-dsa'
import capsule from './capsule.json' with { type: 'json' }
import { buildRequest, checkMainnet } from './receipt.js'
import { deployment, matchDeployment } from './capsule.js'
import { isTxHash } from './wallet.js'

// Public v1 records contain the signature, key and digest, never the original snapshot.
export function decodeDeployment(input) {
  const size = PK_LEN + SIG_LEN + 32
  const encodedBytes = 64 + Math.ceil(size / 32) * 32
  if (
    typeof input !== 'string' ||
    input.length !== capsule.code.length + 2 * encodedBytes ||
    !input.startsWith(capsule.code)
  )
    throw Error('不是 MemeProof v1 存证交易')
  const [payload] = AbiCoder.defaultAbiCoder().decode(['bytes'], '0x' + input.slice(capsule.code.length))
  const bytes = getBytes(payload)
  if (bytes.length !== size) throw Error('存证长度不符')
  const { publicKey, signature, message } = decodeVerifyInput(bytes)
  const proof = { publicKey: hexlify(publicKey), signature: hexlify(signature), digest: hexlify(message) }
  const request = buildRequest(proof)
  const expected = deployment(proof, request)
  if (input !== expected.data) throw Error('交易编码与重建的存证不符')
  return { proof, request, expected }
}

export async function readDeployment(txid, rpc) {
  if (!isTxHash(txid)) throw Error('交易哈希格式错误')
  const tx = await rpc('eth_getTransactionByHash', [txid])
  if (!tx) throw Error('未找到交易，请核对 X Layer 主网交易哈希')
  const { proof, request, expected } = decodeDeployment(tx.input)
  const { height } = await checkMainnet(request, rpc)
  const anchor = await matchDeployment(txid, expected, rpc, tx)
  if (anchor.pending) throw Error('交易尚未确认，请稍后复查')
  return { proof, height, anchor }
}

export function inspectPublic(data, txid) {
  const { anchor, height, proof } = data
  if (
    !isTxHash(txid) ||
    anchor?.txid !== txid ||
    anchor.pending ||
    !Number.isSafeInteger(anchor.block) ||
    anchor.block <= 0 ||
    !Number.isSafeInteger(height) ||
    height < anchor.block ||
    !/^0x[a-f0-9]{40}$/i.test(anchor.addr) ||
    typeof anchor.addr !== 'string'
  )
    throw Error('交易回执与请求不匹配')
  buildRequest(proof)
  return { anchor, height, proof, fingerprint: sha256(proof.publicKey) }
}

export function matchesOriginal(record, receipt) {
  return ['digest', 'publicKey', 'signature'].every((key) => record.proof[key] === receipt[key])
}
