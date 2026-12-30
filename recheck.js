import { registerAnchor } from './metrics.js'
import { buildRequest, checkMainnet } from './receipt.js'
import { deployment, matchDeployment } from './capsule.js'

// No uploaded payload, user-supplied RPC methods, destinations or calldata.
export async function recheck(proof, rpc) {
  if (!proof || Object.keys(proof).some((k) => !['digest', 'publicKey', 'signature', 'txid'].includes(k)))
    throw Error('复验只接受公开签名字段和可选的交易哈希')
  if (proof.txid !== undefined && (typeof proof.txid !== 'string' || !/^0x[0-9a-f]{64}$/i.test(proof.txid)))
    throw Error('交易哈希格式错误')
  const request = buildRequest(proof)
  const result = await checkMainnet(request, rpc)
  if (proof.txid) result.anchor = await matchDeployment(proof.txid, deployment(proof, request), rpc)
  if (result.anchor) await registerAnchor(proof.digest, result.anchor)
  return result
}

export async function handleRecheck(req, res, rpc, operation = recheck) {
  const fail = (status, error) => {
    res.statusCode = status
    res.end(JSON.stringify({ error }))
  }
  if (req.method !== 'POST') return fail(405, '仅支持 POST')
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415, '仅支持 JSON')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 12000) return fail(413, '请求过大')
    chunks.push(chunk)
  }
  let proof
  try {
    proof = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    return fail(400, '请求格式有误')
  }
  try {
    res.end(JSON.stringify(await operation(proof, rpc)))
  } catch (error) {
    if (error instanceof TypeError || error.name === 'TimeoutError') {
      return fail(502, '主网节点暂不可用，请稍后重试')
    }
    fail(422, /^[\u4e00-\u9fff]/.test(error.message) ? error.message : '无法核对凭证或交易')
  }
}
