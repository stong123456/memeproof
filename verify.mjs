import { readDeployment, inspectPublic } from './public-proof.js'
import { rpcCall } from './network.js'
import { deployment, simulateDeployment } from './capsule.js'
import { readFileSync, statSync } from 'node:fs'
import { inspectReceipt, checkFingerprint, maxBytes, proofFields } from './receipt.js'
import { recheck } from './recheck.js'

const rpc = (method, params) => rpcCall('https://rpc.xlayer.tech', method, params)

async function main() {
  const [, , file, option] = process.argv
  if (file === '--tx') {
    const { anchor, height, proof, fingerprint } = inspectPublic(await readDeployment(option, rpc), option)
    const pinned = checkFingerprint(fingerprint, process.env.MEMEPROOF_TRUSTED_FINGERPRINT)
    console.log('X Layer 主网只读验签通过，区块', height)
    console.log('已核对存证合约', anchor.addr, '部署区块', anchor.block)
    console.log('摘要', proof.digest, '公钥 SHA-256', fingerprint)
    console.log(pinned ? '公钥符合预设指纹' : '签名者未确认', '未提供原件，未核对内容')
    return
  }
  if (!file) throw Error('用法 node verify.mjs 文件路径 [--offline、--simulate 或 0x交易哈希]')
  if (statSync(file).size > maxBytes) throw Error('凭证超过 2 MiB')
  const receipt = JSON.parse(readFileSync(file, 'utf8'))
  const { fingerprint, request } = inspectReceipt(receipt)
  const pinned = checkFingerprint(fingerprint, process.env.MEMEPROOF_TRUSTED_FINGERPRINT)
  console.log(pinned ? '签名公钥符合预设指纹' : '未固定签名公钥，签名者身份未确认')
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
}
try {
  await main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
