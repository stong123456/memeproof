import { createHash } from 'node:crypto'
import { pool } from './cloud.js'

const day = 86400000
const date = () => Math.floor(Date.now() / day)
const times = new Map()
const tag = (id) =>
  createHash('sha256')
    .update('mp-v7:' + id)
    .digest('hex')
export function eventKey(event, identity, today = date()) {
  if (!['visit', 'login', 'lookup', 'verify', 'share', 'passport', 'card'].includes(event)) throw Error()
  if (event === 'visit' && !/^[a-f0-9-]{36}$/.test(identity)) throw Error()
  if (event === 'login' && !/^0x[a-f0-9]{40}$/i.test(identity)) throw Error()
  return 'v7:usage:' + today + ':' + event + (['visit', 'login'].includes(event) ? ':' + tag(identity) : '')
}
// No query terms, IPs, wallet addresses, referrers or project IDs in event counters.
export async function count(event, identity) {
  if (!pool) return
  const key = eventKey(event, identity)
  if (identity && times.get(key)) return
  await pool.query(
    `insert into mp.market_history(cache_key,at_ms,data) values($1,$2,'1'::jsonb)
 on conflict(cache_key) do update set data=to_jsonb((mp.market_history.data::text)::bigint+1)`,
    [key, Date.now()],
  )
  if (identity) {
    if (times.size >= 4000) times.clear()
    times.set(key, true)
  }
}
export function usage(rows, today) {
  const out = { verify: 0, lookup: 0, share: 0, passport: 0, card: 0, login: 0 }
  const current = new Set(),
    prior = new Set()
  for (const { cache_key, data } of rows) {
    const [, , d, event, id] = cache_key.split(':')
    if (event === 'visit') {
      if (+d === today) current.add(id)
      if (+d === today - 1) prior.add(id)
    } else if (+d === today && Object.hasOwn(out, event)) out[event] += event === 'login' ? 1 : Number(data)
  }
  return {
    ...out,
    visits: current.size,
    prior: prior.size,
    returns: [...prior].filter((x) => current.has(x)).length,
  }
}
export async function usageReport() {
  if (!pool) return null
  const today = date()
  const r = await pool.query(
    "select cache_key,data from mp.market_history where cache_key like 'v7:usage:%' and at_ms>=$1",
    [day * (today - 1)],
  )
  const stats =
    await pool.query(`select (select coalesce(sum(jsonb_array_length(saved)),0)::int from mp.profiles) follows,
 (select count(*)::int from mp.market_history where cache_key like 'v7:history:%' and case when jsonb_typeof(data)='array' then jsonb_array_length(data)>1 else false end) revisions,
 (select count(*)::int from mp.flow_history) flows`)
  return { ...usage(r.rows, today), ...stats.rows[0], day: today * day }
}
export function summarizeDeployments(rows) {
  const users = new Set()
  let paid = 0n
  for (const { anchor, receipt: r } of rows) {
    if (
      !r ||
      r.status !== '0x1' ||
      !/^0x[0-9a-f]{40}$/i.test(r.from) ||
      r.transactionHash !== anchor.txid ||
      Number(r.blockNumber) !== anchor.block ||
      r.contractAddress?.toLowerCase() !== anchor.addr.toLowerCase() ||
      ![r.gasUsed, r.effectiveGasPrice].every((x) => /^0x[0-9a-f]+$/i.test(x))
    )
      throw Error()
    paid += BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice)
    users.add(r.from.toLowerCase())
  }
  return { deployers: users.size, gasWei: paid.toString(), receipts: rows.length }
}
let cached
export async function deploymentReport(rpc) {
  if (!pool) return null
  if (cached?.until > Date.now()) return cached.task
  const task = (async () => {
    const result = await pool.query(
      'select txid,addr,block::float8 as block from mp.anchors order by verified desc limit 20',
    )
    const rows = []
    if (Number(await rpc('eth_chainId')) !== 196) throw Error()
    for (const anchor of result.rows)
      rows.push({ anchor, receipt: await rpc('eth_getTransactionReceipt', [anchor.txid]) })
    return summarizeDeployments(rows)
  })()
  cached = { until: Date.now() + 300000, task }
  return task
}
