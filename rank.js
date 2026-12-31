// Discovery only. Keep the raw feed available for address lookup and watchlists.
const excluded = new Set([
  'USDC', 'USDC.E', 'USDT', 'USDT0', 'USDT.E', 'USDG', 'DAI', 'USDS', 'USDE', 'FDUSD', 'PYUSD',
  'BTC', 'WBTC', 'XBTC', 'ETH', 'WETH', 'XETH', 'SOL', 'WSOL', 'XSOL', 'OKB', 'WOKB',
])
export function discoverable(p) {
  const symbol = String(p?.symbol ?? '').normalize('NFKC').trim().replace(/^[$]/, '').replaceAll('₮', 'T')
  return !excluded.has(symbol.toUpperCase()) && !/^w[A-Z]{2,5}x$/.test(symbol)
}

export function rank(rows) {
  const best = new Map()
  for (const p of rows) {
    if (!p?.id || !discoverable(p) || p.directoryTime || !Number.isFinite(p.volume) || p.volume <= 0) continue
    const key = p.id.startsWith('0x') ? p.id.toLowerCase() : p.id
    if (!best.has(key) || best.get(key).volume < p.volume) best.set(key, p)
  }
  return [...best.values()].sort((a, b) => b.volume - a.volume || a.id.localeCompare(b.id)).slice(0, 10)
}
