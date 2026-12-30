import { isAddress } from 'ethers'
import { deployment } from './capsule.js'
import { inspectReceipt, checkFingerprint } from './receipt.js'

export const isTxHash = (hash) => typeof hash === 'string' && /^0x[\da-f]{64}$/i.test(hash)

export function checkedDeployment(receipt, simulation, pin) {
  const { request, fingerprint } = inspectReceipt(receipt)
  checkFingerprint(fingerprint, pin)
  const local = deployment(receipt, request)
  if (simulation?.digest !== receipt.digest || simulation.data !== local.data)
    throw Error('模拟与本机重建的存证不一致，已停止部署')
  return local
}

// Called only after an explicit click. Never forward transaction fields from an API.
export async function requestDeployment(wallet, receipt, simulation, pin) {
  const { data, record } = checkedDeployment(receipt, simulation, pin)
  if (typeof wallet?.request !== 'function') throw Error('请使用支持 X Layer 的钱包')
  const requireMainnet = async () => {
    if (Number(await wallet.request({ method: 'eth_chainId' })) !== 196)
      throw Error('请先切换到 X Layer 主网')
  }
  await requireMainnet()
  const [from] = await wallet.request({ method: 'eth_requestAccounts' })
  if (typeof from !== 'string' || !isAddress(from)) throw Error('未获得有效钱包账户')
  const tx = { from, data, value: '0x0' }
  const output = await wallet.request({ method: 'eth_call', params: [{ ...tx }, 'latest'] })
  if (output !== record) throw Error('钱包节点模拟失败，未请求部署')
  await requireMainnet()
  const hash = await wallet.request({ method: 'eth_sendTransaction', params: [{ ...tx, chainId: '0xc4' }] })
  if (!isTxHash(hash)) throw Error('交易状态未知，请先查钱包历史，避免重复部署')
  return hash
}
