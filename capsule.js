import { AbiCoder, concat, toUtf8Bytes, keccak256 } from 'ethers'
import capsule from './capsule.json' with { type: 'json' }

export function deployment({ digest, publicKey }, request) {
  const data = concat([capsule.code, AbiCoder.defaultAbiCoder().encode(['bytes'], [request.data])])
  const record = concat(['0x00', toUtf8Bytes('MemeProof:v1'), digest, keccak256(publicKey)])
  return { data, record }
}

// Caller has already checked chain 196 and rebuilt the calldata from a verified signature.
export async function matchDeployment(txid, { data, record }, rpc) {
  if (!/^0x[0-9a-f]{64}$/i.test(txid)) throw Error('交易哈希格式错误')
  const receipt = await rpc('eth_getTransactionReceipt', [txid])
  if (receipt === null) return { pending: true, txid }
  const addr = receipt?.contractAddress
  if (
    receipt?.status !== '0x1' ||
    !/^0x[0-9a-f]{40}$/i.test(addr) ||
    receipt.transactionHash?.toLowerCase() !== txid.toLowerCase() ||
    !/^0x[0-9a-f]+$/i.test(receipt.blockNumber)
  )
    throw Error('未匹配成功的合约部署')
  const [code, tx] = await Promise.all([
    rpc('eth_getCode', [addr, 'latest']),
    rpc('eth_getTransactionByHash', [txid]),
  ])
  if (
    code !== record ||
    tx?.input !== data ||
    tx.hash?.toLowerCase() !== txid.toLowerCase() ||
    tx.to !== null ||
    BigInt(tx.value) !== 0n
  )
    throw Error('交易或合约与凭证不匹配')
  return { txid, addr, block: Number(receipt.blockNumber) }
}

export async function simulateDeployment({ data, record }, rpc) {
  const tx = { data, value: '0x0' }
  const simulated = await rpc('eth_call', [tx, 'latest'])
  if (simulated !== record) throw Error('模拟结果不匹配')
  const gas = await rpc('eth_estimateGas', [tx])
  const price = await rpc('eth_gasPrice')
  return { data, gas: Number(gas), estimate: ((Number(gas) * Number(price)) / 1e18).toFixed(9) }
}
