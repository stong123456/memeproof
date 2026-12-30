import { tokenPrograms, validAddress, tokenHoldings, tokenUnits, validSignature } from './solana.js'
import { decodeStream, assessLock, stream, mintOffset, streamSize } from './stream.js'
import { rpcCall } from './network.js'
const parsed = { encoding: 'jsonParsed', commitment: 'finalized' }
const txConfig = { ...parsed, maxSupportedTransactionVersion: 1 }
const endpoint = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
export async function call(method, params) {
  const result = await rpcCall(endpoint, method, params)
  if (result == null) throw Error('节点未返回数据')
  return result
}
export function inspect(tx, id, creator, signature) {
  if (tx?.meta?.err !== null || tx.transaction?.signatures?.[0] !== signature) return null
  const msg = tx.transaction.message
  const signed = msg.accountKeys.some((k) => k.pubkey === creator && k.signer === true)
  const all = [...msg.instructions, ...(tx.meta.innerInstructions || []).flatMap((x) => x.instructions)]
  const pre = tx.meta.preTokenBalances || [],
    post = tx.meta.postTokenBalances || []
  const relevant = [...pre, ...post].filter((x) => x.mint === id)
  const sum = (rows) =>
    rows
      .filter((x) => x.owner === creator && x.mint === id)
      .reduce((n, x) => n + BigInt(x.uiTokenAmount.amount), 0n)
  const delta = sum(post) - sum(pre)
  const burns = []
  for (const ix of all) {
    const i = ix.parsed?.info
    if (
      !tokenPrograms.has(ix.programId) ||
      !['burn', 'burnChecked'].includes(ix.parsed?.type) ||
      i?.mint !== id
    )
      continue
    const raw = i.amount ?? i.tokenAmount?.amount
    if (typeof raw !== 'string' || !/^\d{1,20}$/.test(raw) || BigInt(raw) <= 0n) continue
    const src = pre.find((b) => b.mint === id && msg.accountKeys[b.accountIndex]?.pubkey === i.account)
    burns.push({
      raw,
      owner: src?.owner,
      attributed: signed && src?.owner === creator && i.authority === creator,
    })
  }
  const locker = all.some((ix) => ix.programId === stream)
  return {
    signature,
    time: Number.isSafeInteger(tx.blockTime) ? tx.blockTime * 1000 : null,
    slot: tx.slot,
    signed,
    delta: String(delta),
    burns,
    locker,
    related: !!relevant.length || !!burns.length || msg.accountKeys.some((k) => k.pubkey === id),
  }
}
async function lockData(id, creator) {
  const set = await call('getProgramAccounts', [
    stream,
    {
      commitment: 'finalized',
      encoding: 'base64',
      withContext: true,
      filters: [{ dataSize: streamSize }, { memcmp: { offset: mintOffset, bytes: id } }],
    },
  ])
  const rows = set.value.slice(0, 12).map((x) => ({ address: x.pubkey, s: decodeStream(x.account) }))
  if (
    rows.some((x) => !validAddress(x.address) || x.s?.mint !== id) ||
    new Set(rows.map((x) => x.address)).size !== rows.length
  )
    throw Error('锁仓账户无法核对')
  if (!Number.isSafeInteger(set.context.slot) || set.context.slot <= 0) throw Error('缺少采样位置')
  if (!rows.length) return { slot: set.context.slot, items: [], count: 0 }
  const vaults = await call('getMultipleAccounts', [
    rows.map((x) => x.s.vault),
    { ...parsed, minContextSlot: set.context.slot },
  ])
  if (
    !Number.isSafeInteger(set.context.slot) ||
    !Number.isSafeInteger(vaults.context.slot) ||
    vaults.context.slot < set.context.slot
  )
    throw Error('锁仓采样不一致')
  const now = Date.now()
  const items = await Promise.all(rows.map((row, i) => assessLock(row, vaults.value[i], creator, now)))
  return { slot: vaults.context.slot, count: set.value.length, items }
}
export async function trace(id, creator, sig) {
  const errors = []
  const attempt = async (name, promise) => {
    try {
      return await promise
    } catch {
      errors.push(name)
      return null
    }
  }
  const [acc, mint, locks, history] = await Promise.all([
    attempt(
      '余额',
      call('getTokenAccountsByOwner', [creator, { mint: id }, parsed]).then((a) =>
        tokenHoldings(a, id, creator),
      ),
    ),
    attempt(
      '供应量',
      call('getTokenSupply', [id, { commitment: 'finalized' }]).then((x) => tokenUnits(x.value)),
    ),
    attempt('Streamflow', lockData(id, creator)),
    attempt('钱包历史', call('getSignaturesForAddress', [creator, { limit: 12, commitment: 'finalized' }])),
  ])
  const ids = sig
    ? [sig]
    : (history || [])
        .filter((x) => x.err === null && validSignature(x.signature))
        .slice(0, 4)
        .map((x) => x.signature)
  const txs = []
  const mintHistory = sig
    ? []
    : await attempt('代币交易', call('getSignaturesForAddress', [id, { limit: 6, commitment: 'finalized' }]))
  if (mintHistory)
    ids.push(
      ...mintHistory
        .filter((x) => x.err === null && validSignature(x.signature) && !ids.includes(x.signature))
        .slice(0, 2)
        .map((x) => x.signature),
    )
  const lockerTx = new Map()
  if (!sig && locks)
    for (const a of locks.items.filter((a) => a.fromCreator).slice(0, 1)) {
      const rows = await attempt(
        '锁仓交易',
        call('getSignaturesForAddress', [a.address, { limit: 8, commitment: 'finalized' }]),
      )
      const hash = rows?.filter((x) => x.err === null && validSignature(x.signature)).at(-1)?.signature
      if (hash) {
        lockerTx.set(hash, a)
        if (!ids.includes(hash)) ids.push(hash)
      }
    }
  for (const signature of ids) {
    const tx = await attempt('交易解析', call('getTransaction', [signature, txConfig]))
    let item
    try {
      item = inspect(tx, id, creator, signature)
    } catch {
      errors.push('交易解析')
    }
    const lock = lockerTx.get(signature)
    if (
      item?.locker &&
      lock &&
      item.signed &&
      tx.transaction.message.accountKeys.some((k) => k.pubkey === lock.address) &&
      item.related
    )
      lock.transaction = signature
    if (item) txs.push(item)
    else errors.push('未匹配成功交易')
  }
  if (mint && acc?.decimals !== undefined && acc.decimals !== mint.decimals) throw Error('代币精度不一致')
  return {
    creator,
    raw: acc?.raw ?? null,
    slot: acc?.slot,
    supply: mint?.amount,
    decimals: mint?.decimals ?? acc?.decimals,
    locks,
    txs,
    errors: [...new Set(errors)],
    attempted: ids.length,
  }
}
