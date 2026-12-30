import { fetchJson } from './network.js'
import { db, register, enqueue } from './watchdb.js'
import { call, inspect } from './trace.js'
import { setTimeout as wait } from 'node:timers/promises'
import { announcements } from './announcements.js'
const pulse = () => db.prepare("INSERT OR REPLACE INTO state VALUES('pulse',?)").run(String(Date.now()))
const rpc = async (...args) => {
  await wait(850)
  pulse()
  return call(...args)
}
async function page(p, back) {
  const rows = []
  const seen = new Set()
  let before = back ? p.tail : undefined
  do {
    const opts = {
      commitment: 'finalized',
      limit: 250,
      before,
      until: back ? undefined : p.head || undefined,
    }
    const r = await rpc('getSignaturesForAddress', [p.creator, opts])
    if (!Array.isArray(r) || r.length > 250 || (r.length && seen.has(r.at(-1).signature)))
      throw Error('分页数据异常')
    if (r.length) seen.add(r.at(-1).signature)
    rows.push(...r)
    if (back || !p.head || r.length < 250) break
    before = r.at(-1).signature
  } while (before)
  enqueue(p, rows, back)
}
async function parse(p) {
  const job = db
    .prepare('SELECT * FROM jobs WHERE id=? AND body IS NULL AND retry<=? ORDER BY slot DESC LIMIT 1')
    .get(p.id, Date.now())
  if (!job) return false
  try {
    const tx = await rpc('getTransaction', [
      job.sig,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
    ])
    const item = inspect(tx, p.id, p.creator, job.sig)
    if (!item) throw Error()
    db.prepare('UPDATE jobs SET body=? WHERE id=? AND sig=?').run(JSON.stringify(item), p.id, job.sig)
  } catch {
    db.prepare('UPDATE jobs SET tries=tries+1,retry=? WHERE id=? AND sig=?').run(
      Date.now() + Math.min(3600000, 30000 * 2 ** job.tries),
      p.id,
      job.sig,
    )
  }
  return true
}
let next = 0,
  idx = 0
while (true) {
  pulse()
  try {
    if (Date.now() > next) {
      next = Date.now() + 300000
      const list = await fetchJson('http://127.0.0.1:8795/api/pump', {
        signal: AbortSignal.timeout(5000),
      }).catch(() => [])
      if (Array.isArray(list))
        for (const p of list.filter((x) => x.twitter?.includes('/status/')).slice(0, 4)) register(p)
      for (const p of db.prepare('SELECT * FROM targets WHERE active=1').all())
        await announcements(p).catch(() => {})
    }
    const targets = db.prepare('SELECT * FROM targets WHERE active=1 ORDER BY latest').all()
    if (!targets.length) {
      await wait(5000)
      continue
    }
    const p = targets[0]
    if (Date.now() - p.latest > 45000) {
      try {
        await page(p, false)
      } catch {
        db.prepare("UPDATE targets SET latest=?,issue='RPC' WHERE id=?").run(Date.now(), p.id)
      }
    }
    const t = targets[idx++ % targets.length]
    if (t.tail && !t.done && Date.now() - t.back > 90000) {
      try {
        await page(t, true)
      } catch {
        db.prepare('UPDATE targets SET back=? WHERE id=?').run(Date.now(), t.id)
      }
    }
    if (!(await parse(t))) await wait(1000)
  } catch {
    await wait(5000)
  }
}
