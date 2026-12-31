import { isAddress, formatEther } from 'ethers'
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
export async function requestDeployment(wallet, receipt, simulation, pin, report = () => {}) {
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
  const ask = async (method, params = [], message = '钱包节点读取失败，请检查 X Layer 网络') => {
    try {
      return await wallet.request({ method, params })
    } catch (e) {
      if (e?.code === 4001) throw e
      if (/insufficient funds/i.test(e?.message))
        throw Error('当前账户在 X Layer 的可用 OKB 不足，请核对账户和网络。')
      throw Error(message + '（' + method + '）')
    }
  }
  const quantity = (v) => {
    if (typeof v !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(v))
      throw Error('钱包返回的费用或余额格式异常，已停止部署')
    return BigInt(v)
  }
  const hex = (n) => '0x' + n.toString(16)
  const [rawBalance, rawPrice, block] = await Promise.all([
    ask('eth_getBalance', [from, 'pending']),
    ask('eth_gasPrice'),
    ask('eth_getBlockByNumber', ['latest', false]),
  ])
  const balance = quantity(rawBalance),
    price = quantity(rawPrice),
    base = quantity(block?.baseFeePerGas)
  if (!balance) throw Error('当前钱包在 X Layer 主网没有可用 OKB，无法支付部署费。请核对所选账户。')
  if (!base || price < base) throw Error('当前网络报价异常，请稍后重试')
  const priority = price - base
  const maxFee = price
  const fees = { maxFeePerGas: hex(maxFee), maxPriorityFeePerGas: hex(priority) }
  const gas = quantity(
    await ask('eth_estimateGas', [{ ...tx, ...fees }], '当前账户无法估算部署费用，未提交交易'),
  )
  if (!gas || gas > quantity(block.gasLimit)) throw Error('钱包估算的 Gas 无效或超过当前区块上限，已停止部署')
  const limit = gas * maxFee
  if (balance < limit)
    throw Error('当前账户可用 OKB 低于本次执行费上限 ' + formatEther(limit) + ' OKB，请核对 X Layer 余额。')
  const prepared = { ...tx, ...fees, gas: hex(gas) }
  const output = await ask('eth_call', [prepared, 'latest'], '钱包节点模拟合约失败，未提交交易')
  if (output !== record) throw Error('钱包节点模拟失败，未请求部署')
  await requireMainnet()
  const accounts = await ask('eth_accounts')
  if (accounts?.[0]?.toLowerCase() !== from.toLowerCase()) throw Error('钱包账户已切换，请重新估算')
  report(
    '钱包预检通过 · Gas 上限 ' +
      gas +
      ' · 执行费上限 ' +
      formatEther(limit) +
      ' OKB，以钱包最终报价为准。若钱包仍提示估算失败，请取消。',
  )
  let hash
  try {
    hash = await wallet.request({ method: 'eth_sendTransaction', params: [{ ...prepared, chainId: '0xc4' }] })
  } catch (e) {
    if (e?.code === 4001) throw e
    throw Error('钱包未返回交易哈希。请先查看钱包活动，若已有交易请使用回执找回功能，避免重复部署。')
  }
  if (!isTxHash(hash)) throw Error('交易状态未知，请先查钱包历史，避免重复部署')
  return hash
}
