import { fetchText } from './network.js'
import { validAddress } from './solana.js'
import { syncPosts } from './announcements.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { extract, evaluateClaim } from './claims.js'
mkdirSync('.local', { recursive: true })
const db = new DatabaseSync('.local/promises.sqlite')
db.exec(
  'CREATE TABLE IF NOT EXISTS records (seq INTEGER PRIMARY KEY, id TEXT, body TEXT, seen INTEGER, latest INTEGER);CREATE INDEX IF NOT EXISTS tokens ON records(id,seq)',
)
db.exec('CREATE TABLE IF NOT EXISTS samples(id TEXT, minute INTEGER, PRIMARY KEY(id,minute))')
const last = db.prepare('SELECT * FROM records WHERE id=? ORDER BY seq DESC LIMIT 1')
const status = db.prepare(
  'SELECT * FROM records WHERE seq IN (SELECT MAX(seq) FROM records GROUP BY id) ORDER BY seq DESC LIMIT 500',
)
const icons = new Map()
function record(p) {
  if (p.img) {
    if (icons.size >= 1000) icons.delete(icons.keys().next().value)
    icons.set(p.id, p.img)
  }
  const body = JSON.stringify({
    id: p.id,
    symbol: p.symbol,

    name: p.name,
    creator: p.creator,
    description: p.description || '',
    url: p.url,
    tx: p.tx,
  })
  const prev = last.get(p.id)
  if (!prev && !extract(p.description).length) return
  const now = Date.now()
  if (p.live === true && extract(p.description).some((c) => c.key === 'live'))
    db.prepare('INSERT OR IGNORE INTO samples VALUES(?,?)').run(p.id, Math.floor(now / 60000))
  if (prev?.body === body) db.prepare('UPDATE records SET latest=? WHERE seq=?').run(now, prev.seq)
  else db.prepare('INSERT INTO records(id,body,seen,latest) VALUES(?,?,?,?)').run(p.id, body, now, now)
}
export async function fromPage(id) {
  if (!validAddress(id)) throw Error('无效的代币地址')
  const html = await fetchText(
    'https://pump.fun/coin/' + id,
    { signal: AbortSignal.timeout(9000) },
    5 * 1024 * 1024,
  )
  for (const part of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    const chunk = JSON.parse(part[1])
    const start = chunk.indexOf('{"mint":"' + id + '","initialized":')
    if (start < 0) continue
    let d = 0,
      str = false
    for (let i = start; i < chunk.length; i++) {
      let t = chunk[i]
      if (str && t === '\\') {
        i++
        continue
      }
      if (t === '"') str = !str
      if (str) continue
      if (t === '{') d++
      if (t === '}' && !--d) {
        const x = JSON.parse(chunk.slice(start, i + 1))
        if (
          x.mint === id &&
          validAddress(x.creator) &&
          typeof x.symbol === 'string' &&
          typeof x.name === 'string' &&
          (x.description == null || typeof x.description === 'string') &&
          !x.hidden &&
          !x.is_banned &&
          !x.nsfw
        )
          return x
        break
      }
    }
  }
  throw Error('未定位到该地址的公开简介')
}
export function tracker(api) {
  let cursor = 0,
    active,
    feed = [],
    checked = 0,
    count = 0,
    error = false
  async function assess(row, live, proof) {
    const p = JSON.parse(row.body)
    const claims = extract(p.description)
    const now = Date.now()
    const samples = db
      .prepare('SELECT minute FROM samples WHERE id=? AND minute>=? ORDER BY minute DESC')
      .all(p.id, Math.max(Math.floor(now / 60000) - 1439, Math.floor(row.seen / 60000)))
      .map((x) => x.minute * 60000)
    return {
      ...p,
      img: icons.get(p.id),
      samples,
      chain: 'Pump.fun',
      seen: row.seen,
      latest: row.latest,
      checked: now,
      claims: claims.map((c) => ({ ...c, ...evaluateClaim(c, { ...proof, live }, now) })),
    }
  }
  async function scan() {
    db.prepare('DELETE FROM samples WHERE minute<?').run(Math.floor(Date.now() / 60000) - 1440)
    const list = [...(await api('pump'))]
    count = list.length
    void syncPosts(list).catch(() => {})
    for (const p of list) record(p)
    const older = status
      .all()
      .filter((r) => !list.some((p) => p.id === r.id) && Date.now() - r.latest > 300000)
    if (older.length) {
      const id = older[cursor++ % older.length].id
      try {
        const x = await fromPage(id)
        const p = {
          id,
          creator: x.creator,
          name: x.name,
          symbol: x.symbol,
          description: x.description,
          tx: x.create_tx,
          url: 'https://pump.fun/coin/' + id,
          live: x.is_currently_live,
        }
        record(p)
        list.push(p)
      } catch { /* Skip this unavailable source and continue scanning. */ }
    }
    const rows = status.all(),
      ids = new Set()
    const fresh = []
    for (const row of rows) {
      if (ids.has(row.id)) continue
      ids.add(row.id)
      const p = list.find((x) => x.id === row.id)
      const rules = extract(JSON.parse(row.body).description)
      if (!rules.length) continue
      const proof =
        p && rules.some((c) => ['mint', 'freeze'].includes(c.key))
          ? await api('proof', row.id).catch(() => null)
          : null
      fresh.push(await assess(row, p?.live, proof))
    }
    feed = fresh.sort((a, b) => b.latest - a.latest)
    checked = Date.now()
    error = false
  }
  function start() {
    if (!active)
      active = scan()
        .catch(() => {
          error = true
        })
        .finally(() => {
          active = null
        })
    return active
  }
  return {
    start,
    async get(id) {
      if (!checked) await start()
      if (!id) return { feed, checked, count, error }
      const previous = db.prepare('SELECT * FROM records WHERE id=? ORDER BY seq DESC LIMIT 10')
      let p,
        failed = false
      try {
        p = (await api('pump')).find((x) => x.id === id)
      } catch { /* Fall back to the direct token lookup below. */ }
      if (!p)
        try {
          const x = await fromPage(id)
          p = {
            id,
            creator: x.creator,
            name: x.name,
            symbol: x.symbol,
            description: x.description,
            tx: x.create_tx,
            url: 'https://pump.fun/coin/' + id,
            live: x.is_currently_live,
          }
        } catch {
          failed = true
        }
      if (p) record(p)
      const rows = previous.all(id)
      if (p && rows.length && !feed.some((a) => a.id === id) && extract(p.description).length)
        feed = [await assess(rows[0], p.live, null), ...feed.slice(0, 499)]
      if (!rows.length) return { failed, claims: [] }
      const proof =
        !failed && extract(p.description).some((c) => ['mint', 'freeze'].includes(c.key))
          ? await api('proof', id).catch(() => null)
          : null
      return {
        ...(await assess(rows[0], p?.live, proof)),
        failed,
        history: rows
          .slice(1)
          .map((r) => ({ text: JSON.parse(r.body).description, seen: r.seen, latest: r.latest })),
      }
    },
  }
}
