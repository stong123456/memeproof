import { deployment, simulateDeployment } from './capsule.js'
import { readFileSync, statSync } from 'node:fs'
import { inspectReceipt, maxBytes, proofFields } from './receipt.js'
import { recheck } from './recheck.js'

async function rpc(method, params = []) {
  const response = await fetch('https://rpc.xlayer.tech', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error('节点不可用')
  const { result, error } = await response.json()
  if (error) throw Error(error.message)
  return result
}

try {
  const [, , file, option] = process.argv
  if (!file) throw Error('用法 node verify.mjs 文件路径 [--offline、--simulate 或 0x交易哈希]')
  if (statSync(file).size > maxBytes) throw Error('凭证超过 2 MiB')
  const receipt = JSON.parse(readFileSync(file, 'utf8'))
  const { fingerprint, request } = inspectReceipt(receipt)
  console.log('本地验签通过，内容摘要', receipt.digest, '\n签名公钥 SHA-256', fingerprint)
  if (option !== '--offline') {
    const proof = proofFields(receipt)
    if (option && option !== '--simulate') proof.txid = option
    const { height, anchor } = await recheck(proof, rpc)
    console.log('X Layer 主网只读验签通过，区块', height)
    if (option === '--simulate') {
      const { gas, estimate } = await simulateDeployment(deployment(proof, request), rpc)
      console.log('合约创建模拟通过，估算 Gas', gas, '约', estimate, 'OKB，未广播交易')
    }
    if (anchor?.pending) throw Error('暂未找到部署回执')
    if (anchor) console.log('已核对存证合约', anchor.addr, '部署区块', anchor.block)
    else console.log('未核对永久存证')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
