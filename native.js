import { Interface, keccak256, id as hash, formatUnits } from 'ethers'
import { concentration } from './okx.js'
import { signSnapshot } from './seal.js'
const address = /^0x[0-9a-f]{40}$/i
const hex = (n) => '0x' + n.toString(16)
export const CAT = '0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb'
const abi = new Interface(
  [
    'symbol() view returns(string)',
    'decimals() view returns(uint8)',
    'totalSupply() view returns(uint256)',
    'balanceOf(address) view returns(uint256)',
    'owner() view returns(address)',
    'paused() view returns(bool)',
    'token0() view returns(address)',
    'token1() view returns(address)',
    'factory() view returns(address)',
  ].map((x) => 'function ' + x),
)
export async function origin(id, tip, rpc) {
  let lo = 0,
    hi = tip
  if (id === CAT) hi = 79260470
  else
    while (hi - lo > 1) {
      const mid = Math.floor((hi + lo) / 2)
      if ((await rpc('eth_getCode', [id, hex(mid)])) === '0x') lo = mid
      else hi = mid
    }
  const b = hex(hi)
  const [before, code, block, logs] = await Promise.all([
    rpc('eth_getCode', [id, hex(hi - 1)]),
    rpc('eth_getCode', [id, b]),
    rpc('eth_getBlockByNumber', [b, false]),
    rpc('eth_getLogs', [{ address: id, fromBlock: b, toBlock: b }]),
  ])
  if (before !== '0x' || !/^0x[0-9a-f]+$/i.test(code)) return null
  const log = logs.find(
    (l) => l.topics[0] === hash('Transfer(address,address,uint256)') && BigInt(l.topics[1]) === 0n,
  )
  const txid = log?.transactionHash || logs[0]?.transactionHash
  if (!txid || !block.transactions.includes(txid)) return { height: hi }
  const r = await rpc('eth_getTransactionReceipt', [txid])
  if (
    r.status !== '0x1' ||
    r.blockHash !== block.hash ||
    r.transactionHash !== txid ||
    !r.logs.some((l) => l.address.toLowerCase() === id)
  )
    return null
  return {
    height: hi,
    txid,
    initiator: r.from,
    target: r.to,
    direct: r.contractAddress?.toLowerCase() === id,
    mintLog: !!log,
  }
}
const origins = new Map()
export async function native(id, rpc, api) {
  id = id.toLowerCase()
  if (!address.test(id) || Number(await rpc('eth_chainId', [])) !== 196) throw Error('网络或地址错误')
  const block = await rpc('eth_getBlockByNumber', ['latest', false]),
    tag = block.number
  const code = await rpc('eth_getCode', [id, tag])
  if (!/^0x([0-9a-f]{2})+$/i.test(code)) throw Error('没有合约代码')
  async function call(to, method, ...args) {
    try {
      const raw = await rpc('eth_call', [{ to, data: abi.encodeFunctionData(method, args) }, tag])
      const val = abi.decodeFunctionResult(method, raw)[0]
      return typeof val === 'bigint' ? String(val) : val
    } catch {
      return null
    }
  }
  async function liquidity() {
    const pool =
      id === CAT
        ? '0x59a94ded8ad2943992a2df652d26762dbe269834'
        : (await api('x')).find((x) => x.id.toLowerCase() === id)?.pool || (await api('search', id))[0]?.pool
    if (!address.test(pool)) return null
    const [a, b, factory] = await Promise.all(['token0', 'token1', 'factory'].map((k) => call(pool, k)))
    if (!a || !b || a === b || ![a, b].some((t) => t.toLowerCase() === id)) return null
    const assets = await Promise.all(
      [a, b].map(async (token) => {
        const [symbol, decimals, balance] = await Promise.all([
          call(token, 'symbol'),
          call(token, 'decimals'),
          call(token, 'balanceOf', pool),
        ])
        return {
          token,
          symbol,
          balance:
            balance !== null && decimals !== null && +decimals <= 80 ? formatUnits(balance, +decimals) : null,
        }
      }),
    )
    return { pool, factory, assets }
  }
  const [symbol, decimals, supply, owner, paused, pair, creation, top10] = await Promise.all([
    call(id, 'symbol'),
    call(id, 'decimals'),
    call(id, 'totalSupply'),
    call(id, 'owner'),
    call(id, 'paused'),
    liquidity().catch(() => null),
    origins.get(id) || origin(id, Number(tag), rpc).catch(() => null),
    concentration(id).catch(() => null),
  ])
  if (creation?.txid) {
    if (origins.size >= 256) origins.clear()
    origins.set(id, creation)
  }
  if (!symbol || decimals === null || +decimals > 80 || supply === null) throw Error('代币元数据未确认')
  if ((await rpc('eth_getBlockByNumber', [tag, false])).hash !== block.hash) throw Error('区块已变化')
  const implementation = code.match(
    /^0x363d3d373d3d3d363d73([a-f0-9]{40})5af43d82803e903d91602b57fd5bf3$/i,
  )?.[1]
  return signSnapshot({
    kind: 'native',
    chain: 196,
    token: id,
    height: Number(tag),
    blockHash: block.hash,
    checked: Date.now(),
    symbol,
    decimals,
    supply: formatUnits(supply, +decimals),
    codeHash: keccak256(code),
    size: (code.length - 2) / 2,
    implementation: implementation ? '0x' + implementation : null,
    owner,
    paused,
    pair,
    creation,
    top10,
  })
}
