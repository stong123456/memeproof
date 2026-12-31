export function rank(rows) {
  const best = new Map()
  for (const p of rows) {
    if (!p?.id || p.directoryTime || !Number.isFinite(p.volume) || p.volume <= 0) continue
    const key = p.id.startsWith('0x') ? p.id.toLowerCase() : p.id
    if (!best.has(key) || best.get(key).volume < p.volume) best.set(key, p)
  }
  return [...best.values()].sort((a, b) => b.volume - a.volume || a.id.localeCompare(b.id)).slice(0, 10)
}
