import pg from 'pg'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { currentWallet } from './auth.js'
import { validAddress } from './solana.js'

export const pool = process.env.MP_DB_PASSWORD
  ? new pg.Pool({
      host: 'aws-0-ap-southeast-1.pooler.supabase.com',
      port: 6543,
      database: 'postgres',
      user: 'mp_backend.izggsjkvtgpqyqmvjcwg',
      password: process.env.MP_DB_PASSWORD,
      ssl: { ca: readFileSync(new URL('./supabase/ca.crt', import.meta.url)) },
      max: 4,
      connectionTimeoutMillis: 6000,
      query_timeout: 10000,
    })
  : null
pool?.on('error', () => console.warn('云数据库连接中断'))

export function validProfile(data) {
  const str = (s, max) => typeof s === 'string' && s.length <= max && !s.includes('\0')
  const project = (p) => p && str(p.id, 64) && (/^0x[a-f0-9]{40}$/i.test(p.id) || validAddress(p.id))
  return (
    Number.isSafeInteger(data?.revision) &&
    data.revision >= 0 &&
    Array.isArray(data.saved) &&
    data.saved.length <= 500 &&
    data.saved.every(
      (p) =>
        project(p) &&
        str(p.symbol, 256) &&
        Object.keys(p).every(
          (k) =>
            ['id', 'name', 'chain', 'symbol', 'url', 'img'].includes(k) && (p[k] == null || str(p[k], 2048)),
        ),
    ) &&
    Array.isArray(data.notes) &&
    data.notes.length <= 500 &&
    data.notes.every(
      (n) =>
        project(n) &&
        Number.isSafeInteger(n.at) &&
        str(n.text, 300) &&
        n.text.trim() &&
        str(n.date, 10) &&
        /^\d{4}-\d\d-\d\d$/.test(n.date) &&
        str(n.url, 2048) &&
        /^https:\/\//i.test(n.url) &&
        URL.canParse(n.url) &&
        Object.keys(n).every((k) => ['id', 'text', 'date', 'at', 'url'].includes(k)),
    )
  )
}
export async function sync(req, send) {
  const address = currentWallet(req)
  if (!address || req.headers['x-memeproof-wallet'] !== address) return send(401, { error: '请重新登录钱包' })
  if (!pool) return send(503, { error: '云同步未配置' })
  const key = createHash('sha256')
    .update('wallet:196:' + address)
    .digest('hex')
  if (req.method !== 'POST') {
    const { rows } = await pool.query('select saved,notes,revision from mp.profiles where player=$1', [key])
    return send(200, rows[0] || { saved: [], notes: [], revision: 0 })
  }
  if (req.headers['content-type'] !== 'application/json') return send(415, {})
  let size = 0,
    chunks = []
  for await (const part of req) {
    if ((size += part.length) > 1000000) return send(413, { error: '内容过多，请减少记录' })
    chunks.push(part)
  }
  let data
  try {
    data = JSON.parse(Buffer.concat(chunks))
  } catch {
    return send(400, {})
  }
  if (!validProfile(data)) return send(400, { error: '记录格式有误或超过每类 500 条上限' })
  const { saved, notes, revision } = data
  const { rows } = await pool.query(
    revision === 0
      ? 'insert into mp.profiles(player,saved,notes,revision) values($1,$2,$3,1) on conflict do nothing returning revision'
      : 'update mp.profiles set saved=$2,notes=$3,revision=revision+1,updated=now() where player=$1 and revision=$4 returning revision',
    [key, JSON.stringify(saved), JSON.stringify(notes), ...(revision ? [revision] : [])],
  )
  return rows.length ? send(200, rows[0]) : send(409, { error: '其他设备已修改，正在刷新，请再次操作' })
}

