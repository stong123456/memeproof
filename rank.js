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
  return uniqueMarkets(rows.filter(p => p?.id && discoverable(p) && !p.directoryTime &&
    Number.isFinite(p.volume) && p.volume > 0))
    .sort((a,b) => b.volume - a.volume || a.id.localeCompare(b.id))
}
export function uniqueMarkets(rows) {
  const best = new Map()
  for (const p of rows) {
    if (!p?.id) continue
    const key = /^0x/i.test(p.id) ? p.id.toLowerCase() : p.id
    const old = best.get(key)
    if (!old) { best.set(key,p); continue }
    const [winner,other] = (p.volume ?? -1) > (old.volume ?? -1) ||
      (old.directoryTime && !p.directoryTime) ? [p,old] : [old,p]
    best.set(key, {...winner, img:winner.img || other.img, cap:winner.cap ?? other.cap,
      price:winner.price ?? other.price, volume1h:winner.volume1h ?? other.volume1h})
  }
  return [...best.values()]
}
