import { createHash } from 'node:crypto'
import { pool } from './cloud.js'
import { currentWallet } from './auth.js'
import { signSnapshot, signerInfo } from './seal.js'
import { trustedSnapshot, subject, validateVersions } from './proof-model.js'
import { validAddress } from './solana.js'

export const day = 86400000
const memory = new Map()
const pin = signerInfo.fingerprint
const evm = (id) => /^0x[0-9a-f]{40}$/.test(id)
const hash = (s) => createHash('sha256').update(s).digest('hex')
const retained = 30 * day
async function read(key) {
  if (!pool) return memory.get(key)
  return (await pool.query('select at_ms,data from mp.market_history where cache_key=$1', [key])).rows[0]
}
async function save(key, data, at, prior) {
  if (!pool) {
    if (memory.size >= 256 && !memory.has(key)) memory.delete(memory.keys().next().value)
    memory.set(key, { at_ms: at, data })
    return true
  }
  const r = await pool.query(
    'insert into mp.market_history(cache_key,at_ms,data) values($1,$2,$3) on conflict(cache_key) do update set at_ms=excluded.at_ms,data=excluded.data where mp.market_history.at_ms=$4',
    [key, at, JSON.stringify(data), prior ?? -1],
  )
  return r.rowCount === 1
}
export function candidateVersions(s, files) {
  const id = subject(s)
  const previous = validateVersions(files, id, pin).at(-1)
  if (
    s.kind !== 'statement' ||
    s.section ||
    typeof s.description !== 'string' ||
    s.description.length > 25000 ||
    (evm(id) ? !s.profileRead || !s.description || s.chain !== 196 : !validAddress(id)) ||
    !Number.isSafeInteger(s.checked)
  )
    return files
  const list = files.slice()
  const observations = [
    ...(s.history || []).slice(0, 9).reverse(),
    { text: s.description, seen: s.observed?.first || s.checked },
  ]
  let last = previous
  for (const row of observations) {
    if (
      !Number.isSafeInteger(row.seen) ||
      row.seen > s.checked ||
      typeof row.text !== 'string' ||
      row.text.length > 25000 ||
      (last && (row.seen <= last.s.checked || row.text === last.s.description))
    )
      continue
    const revision = {
      kind: 'statement',
      section: 'profile-version',
      ...(evm(id) ? { token: id, chain: 196 } : { mint: id }),
      source: s.source,
      description: row.text,
      checked: row.seen,
      version: (last?.s.version || 0) + 1,
      previous: last?.digest || null,
    }
    const file = signSnapshot(revision)
    list.push(file)
    last = { s: revision, digest: file.digest }
  }
  return list.length === files.length ? files : list.slice(-10)
}
export async function history(file) {
  const s = trustedSnapshot(file, pin),
    key = 'v7:history:' + subject(s)
  for (let i = 0; i < 2; i++) {
    const row = await read(key)
    const files = row && row.at_ms > Date.now() - retained ? row.data : []
    const next = candidateVersions(s, files)
    if (
      next === files ||
      (await save(key, next, Math.max(Date.now(), Number(row?.at_ms || 0) + 1), row?.at_ms))
    )
      return next
  }
  throw Error('Concurrent version update')
}
export function canPublish(file, address, expected = pin) {
  const s = trustedSnapshot(file, expected)
  if (s.kind === 'passport') return !!address && s.account === hash('wallet:196:' + address)
  if (s.kind !== 'statement' || s.section) return false
  return s.chain === 196 ? evm(s.token) : validAddress(s.mint)
}
export async function share(req, send, q) {
  if (req.method !== 'POST') {
    const row = await read('v7:proof:' + q)
    if (!row || Number(row.at_ms) <= Date.now() - retained || row.data.digest !== q)
      return send(404, { error: '凭证不存在或已过期' })
    return send(200, row.data)
  }
  if (req.headers['content-type'] !== 'application/json' || req.headers['x-memeproof-share'] !== 'public')
    return send(403, {})
  let size = 0,
    buf = []
  for await (const b of req) {
    if ((size += b.length) > 260000) return send(413, {})
    buf.push(b)
  }
  let file
  try {
    const { payload, digest, signature, publicKey, request, algorithm } = JSON.parse(
      Buffer.concat(buf).toString(),
    )
    file = { payload, digest, signature, publicKey, request, algorithm }
    if (!canPublish(file, currentWallet(req))) return send(403, {})
  } catch {
    return send(400, {})
  }
  const at = Date.now(),
    key = 'v7:proof:' + file.digest
  const old = await read(key)
  if (!(await save(key, file, at, old?.at_ms)) && !(await read(key))) return send(503, {})
  return send(200, { digest: file.digest, persistent: !!pool })
}
