export const decisions = { hit: '命中', miss: '未命中', unknown: '证据不足' }

export function passport(rows) {
  const scored = rows.filter((r) => ['hit', 'miss'].includes(r.result?.status))
  const hits = scored.filter((r) => r.result.status === 'hit').length
  let streak = 0
  for (const row of scored) {
    if (row.result.status !== 'hit') break
    streak++
  }
  return {
    scored: scored.length,
    hits,
    streak,
    accuracy: scored.length ? Math.round((hits * 100) / scored.length) + '%' : '—',
    pending: rows.filter((r) => !r.result).length,
  }
}
