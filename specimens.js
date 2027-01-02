import { decodeOutput } from 'xlayer-pqc/ml-dsa'
// Confirmed mainnet deployments from SUBMISSION.md. Always recheck before reporting a live result.
export const issuer = '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9'
export const specimens = [
  {
    symbol: '量子猫',
    file: 'quantum-cat',
    kind: 'native',
    digest: '0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a',
    txid: '0x7c3097314dd41e8509b01e019cf90882cfbbf1c1856d0475fc0304991b717170',
    addr: '0x7daf1b1b2de7eea5a1bd782e23345cb2de0e01fa',
    block: 79926955,
  },
  {
    symbol: 'Fartcoin',
    file: 'mainnet',
    kind: 'dna',
    digest: '0x2d92886975630f0563cefd4be7d9236c19138b950fa38dd9dd8fa757a5212e5f',
    txid: '0x758c5315cb94421b34a2b350944da15eb61984634af22fc439014ae080c6525a',
    addr: '0x18a20d593700da59681d7f860afe64a50ca82927',
    block: 79926965,
  },
]
// A pending transaction can accompany a valid precompile call, but it cannot
// stand in for a confirmed deployment or a different transaction.
export function verifiedBlock(result, expected) {
  const anchor = result?.anchor
  if (
    result?.chain !== 196 ||
    !Number.isSafeInteger(result.height) ||
    result.height <= 0 ||
    typeof result.result !== 'string' ||
    !decodeOutput(result.result)
  )
    throw Error('主网验签结果无效')
  if (!expected) {
    if (anchor != null) throw Error('主网返回了未请求的存证')
    return result.height
  }
  if (
    typeof expected.txid !== 'string' ||
    !/^0x[a-f0-9]{64}$/i.test(expected.txid) ||
    anchor?.txid !== expected.txid
  )
    throw Error('存证交易不匹配')
  if (
    anchor.pending === true &&
    anchor.addr === undefined &&
    anchor.block === undefined &&
    expected.addr === undefined &&
    expected.block === undefined
  )
    return result.height
  if (
    anchor.pending ||
    typeof anchor.addr !== 'string' ||
    !/^0x[a-f0-9]{40}$/i.test(anchor.addr) ||
    !Number.isSafeInteger(anchor.block) ||
    anchor.block <= 0 ||
    result.height < anchor.block ||
    (expected.addr !== undefined && anchor.addr !== expected.addr) ||
    (expected.block !== undefined && anchor.block !== expected.block)
  )
    throw Error('主网结果与存证不符')
  return result.height
}
