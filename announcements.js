import { fetchJson } from './network.js'
import { extract } from './claims.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
mkdirSync('.local', { recursive: true })
const db = new DatabaseSync('.local/x.sqlite')
db.exec(
  'CREATE TABLE IF NOT EXISTS posts(mint TEXT, handle TEXT, tweet TEXT, body TEXT, seen INTEGER, PRIMARY KEY(mint,tweet,body))',
)
export function account(link) {
  if (typeof link !== 'string' || link.length > 2048) return
  const m = link.match(
    /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})(?:\/status\/(\d{10,22}))?\/?(?:[?#].*)?$/i,
  )
  if (m && !/^(i|home|search|intent|share|explore)$/i.test(m[1])) return { handle: m[1], id: m[2] }
}
const fetched = new Map()
async function collect(p, a) {
  const { handle, id } = a
  const posts = []
  let limited = false
  if (id) {
    try {
      const { tweet: t } = await fetchJson('https://api.fxtwitter.com/' + handle + '/status/' + id, {
        signal: AbortSignal.timeout(7000),
      })

      if (t?.id === id && t.author.screen_name.toLowerCase() === handle.toLowerCase())
        posts.push({ id, text: t.text, date: t.created_at })
      else limited = true
    } catch {
      limited = true
    }
  }
  if (id && !posts.length) {
    try {
      const t = await fetchJson('https://api.vxtwitter.com/' + handle + '/status/' + id, {
        signal: AbortSignal.timeout(6500),
      })
      if (String(t.tweetID) === id && t.user_screen_name?.toLowerCase() === handle.toLowerCase() && t.text)
        posts.push({ id, text: t.text, date: t.date })
    } catch { /* An unavailable post is not evidence. */ }
  }
  if (process.env.TWITTER_TOKEN && process.env.ENABLE_PAID_X === 'yes') {
    try {
      const j = await fetchJson('https://ai.6551.io/open/twitter_user_tweets', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + process.env.TWITTER_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ username: handle, maxResults: 15, product: 'Latest' }),
        signal: AbortSignal.timeout(7000),
      })

      if (!Array.isArray(j.data)) throw Error()
      for (const t of j.data)
        if (
          String(t.userScreenName || t.user?.screen_name).toLowerCase() === handle.toLowerCase() &&
          /^\d+$/.test(t.id) &&
          !t.isRetweet &&
          t.text
        )
          posts.push({ id: t.id, text: t.text, date: t.createdAt })
    } catch {
      limited = true
    }
  } else limited = true
  for (const t of posts)
    if (typeof t.text === 'string' && t.text.length <= 25000 && t.text)
      db.prepare('INSERT OR IGNORE INTO posts VALUES (?,?,?,?,?)').run(
        p.id,
        handle,
        String(t.id),
        JSON.stringify(t),
        Date.now(),
      )
  return limited
}
export async function announcements(p) {
  const a = account(p.twitter)
  if (!a) return { posts: publicPosts(p.id), limited: true }
  const key = p.id + ':' + a.handle + ':' + (a.id || '')
  if (fetched.size >= 600) fetched.delete(fetched.keys().next().value)
  if (!fetched.has(key) || fetched.get(key).until < Date.now())
    fetched.set(key, { until: Date.now() + 900000, task: collect(p, a) })
  const limited = await fetched.get(key).task
  const posts = db
    .prepare('SELECT * FROM posts WHERE mint=? AND handle=? ORDER BY seen DESC LIMIT 20')
    .all(p.id, a.handle)
    .map((r) => {
      const t = JSON.parse(r.body)
      return {
        ...t,
        source: 'https://x.com/' + a.handle + '/status/' + r.tweet,
        seen: r.seen,
        mentionsMint: mentionsMint(t.text, p.id),
        claims: extract(t.text),
      }
    })
  const other = publicPosts(p.id).filter((t) => !posts.some((x) => x.id === t.id))
  return { handle: a.handle, posts: [...posts, ...other], limited }
}
export async function syncPosts(list) {
  for (const p of list.filter((p) => account(p.twitter)?.id || process.env.TWITTER_TOKEN).slice(0, 50))
    await announcements(p).catch(() => {})
}

export function publicPosts(id = '') {
  const rows = db
    .prepare("SELECT * FROM posts WHERE (?='' OR mint=?) ORDER BY seen DESC LIMIT 50")
    .all(id, id)
  const seen = new Set()
  return rows
    .filter((r) => {
      const k = r.mint + r.tweet
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .map((r) => {
      const t = JSON.parse(r.body)
      return {
        ...t,
        mint: r.mint,
        handle: r.handle,
        source: 'https://x.com/' + r.handle + '/status/' + r.tweet,
        seen: r.seen,
        mentionsMint: mentionsMint(t.text, r.mint),
        claims: extract(t.text),
      }
    })
}

export function mentionsMint(text, mint) {
  return typeof text === 'string' && text.split(/[^1-9A-HJ-NP-Za-km-z]+/).includes(mint)
}
