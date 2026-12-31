import { pool } from './cloud.js'
import { readFileSync } from 'node:fs'
export const featured = JSON.parse(readFileSync(new URL('./public/mainnet.json', import.meta.url), 'utf8'))
export const cat = JSON.parse(readFileSync(new URL('./public/quantum-cat.json', import.meta.url), 'utf8'))
export async function stored(digest) {
  if (!pool) return null
  return (
    await pool.query('select txid,addr,block::float8 as block from mp.anchors where digest=$1', [digest])
  ).rows[0]
}
export async function registerAnchor(digest, result) {
  if (pool && result?.addr && !result.pending && result.txid && result.block > 0) {
    await pool.query(
      'insert into mp.anchors(digest,txid,addr,block) values($1,$2,$3,$4) on conflict do nothing',
      [digest, result.txid, result.addr, result.block],
    )
  }
  return result
}
export function coverage({ feed, checked, error }) {
  return {
    checked,
    stale: error,
    projects: checked ? feed.length : null,
    creators: checked ? new Set(feed.map((p) => p.creator).filter(Boolean)).size : null,
    claims: checked ? feed.reduce((n, p) => n + p.claims.length, 0) : null,
  }
}
export async function metrics(source) {
  const result = { ...coverage(source), time: Date.now(), digest: featured.digest }
  if (!pool) return result
  const { rows } =
    await pool.query(`select count(distinct player)::int players,count(*)::int picks,count(*) filter(where result::jsonb->'payload' is not null and (result::jsonb->>'payload')::jsonb->>'status' in ('hit','miss'))::int scored,
 (select count(*)::int from mp.issued) issued,(select count(*)::int from mp.anchors) anchors from mp.picks`)
  return { ...result, ...rows[0], example: await stored(featured.digest), cat: await stored(cat.digest) }
}
