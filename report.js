import { saveJson } from './files.js'
import { validAddress, validSignature } from './solana.js'
import { correlate, reportSource } from './statement.js'
import { register, activity } from './watchdb.js'
import { announcements } from './announcements.js'
import { trace } from './trace.js'
import { seal } from './seal.js'
import { fromPage } from './collector.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
const pending = new Map()
mkdirSync('.local', { recursive: true })
const log = new DatabaseSync('.local/wallets.sqlite')
log.exec(
  'CREATE TABLE IF NOT EXISTS events (mint TEXT, signature TEXT, body TEXT, at INTEGER, PRIMARY KEY(mint,signature))',
)
mkdirSync('.local/receipts', { recursive: true })
export async function report(key, api, rpc, monitor, local = false) {
  const [id, sig] = key.split(':')
  if (!validAddress(id) || key.split(':').length > 2 || (sig !== undefined && !validSignature(sig)))
    throw Error('地址或交易签名格式有误')
  const cacheKey = (local ? 'local:' : 'web:') + key
  if (pending.get(cacheKey)?.until > Date.now()) return pending.get(cacheKey).task
  for (const [id, entry] of pending) if (entry.until < Date.now()) pending.delete(id)
  if (pending.size >= 80) throw Error('服务繁忙')
  async function run() {
    let p = await api('pump')
      .then((a) => a.find((x) => x.id === id))
      .catch(() => null)
    if (!p) {
      const x = await fromPage(id)
      p = { id, creator: x.creator, twitter: x.twitter, description: x.description, tx: x.create_tx }
    }
    if (!validAddress(p.creator)) throw Error('缺少有效创建者')
    if (local) register(p)
    const [social, wallet, source] = await Promise.all([
      announcements(p),
      trace(id, p.creator, sig),
      monitor.get(id),
    ])
    if (local) {
      for (const tx of wallet.txs)
        if (tx.burns.length || tx.locker || (tx.signed && tx.delta !== '0'))
          log
            .prepare('INSERT OR IGNORE INTO events VALUES(?,?,?,?)')
            .run(id, tx.signature, JSON.stringify(tx), tx.time || 0)
      wallet.history = log
        .prepare('SELECT body FROM events WHERE mint=? ORDER BY at DESC LIMIT 30')
        .all(id)
        .map((x) => JSON.parse(x.body))
        .filter((x) => !wallet.txs.some((t) => t.signature === x.signature))
      wallet.history = [
        ...new Map(
          [
            ...wallet.history,
            ...activity(id).filter((t) => t.related && !wallet.txs.some((x) => x.signature === t.signature)),
          ].map((t) => [t.signature, t]),
        ).values(),
      ].slice(0, 50)
    }
    const socialCopy = structuredClone(social)
    correlate(socialCopy, wallet)
    const snapshot = { ...reportSource(p, source), social: socialCopy, wallet, checked: Date.now() }
    const receipt = await seal({ ...snapshot, requestedSignature: sig }, rpc)
    if (local) saveJson('.local/receipts/' + receipt.digest + '.json', receipt)
    return receipt
  }
  const task = run()
  pending.set(cacheKey, { until: Date.now() + 60000, task })
  try {
    return await task
  } catch (e) {
    if (pending.get(cacheKey)?.task === task) pending.delete(cacheKey)
    throw e
  }
}
