import { fetchText } from './network.js'
export const market = 'https://web3.okx.com/zh-hans/token/x-layer'
const plain = (s) =>
  s
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .trim()
function amount(s) {
  const m = s.match(/^\$([\d,.]+)([KMBT]?)/i)
  if (!m) return null
  const n = Number(m[1].replaceAll(',', '')) * 1000 ** ' KMBT'.indexOf(m[2].toUpperCase())
  return Number.isFinite(n) ? n : null
}
export function parseMarket(html) {
  if (!/<th\b[^>]*>[^]*?1h成交额/.test(html)) throw Error('榜单周期不可用')
  const list = new Map()
  for (const [tr] of html.matchAll(/<tr\b.*?<\/tr>/gs)) {
    const cells = [...tr.matchAll(/<td\b.*?<\/td>/gs)].map((m) => plain(m[0]))
    const a = tr.match(/href="\/zh-hans\/token\/x-layer\/(0x[0-9a-f]{40})"[^>]*>(.*?)<\/a>/is)
    if (!a) continue
    const id = a[1].toLowerCase(),
      symbol = plain(a[2]).slice(0, 64),
      volume1h = amount(cells[3] || '')
    const img = tr.match(/src="(https:\/\/web3\.okx\.com\/cdn\/web3\/currency\/token\/[^"]+)"/)?.[1]
    if (symbol && volume1h > 0 && !list.has(id))
      list.set(id, {
        id,
        symbol,
        name: symbol,
        chain: 'X Layer',
        volume1h,
        cap: amount(cells[1] || ''),
        img,
        url: market + '/' + id,
      })
  }
  if (!list.size) throw Error('缺少可核对的行情')
  return [...list.values()]
}
let cache, pending
export async function okxMarket() {
  if (cache && Date.now() - cache.at < 60000) return cache
  if (!pending)
    pending = fetchText(market)
      .then((html) => (cache = { rows: parseMarket(html), at: Date.now() }))
      .catch(() => {
        if (cache && Date.now() - cache.at < 900000) return { ...cache, stale: true }
        return { rows: [], stale: true }
      })
      .finally(() => (pending = null))
  return pending
}
export async function concentration(id) {
  const html = await fetchText(market + '/' + id)
  const text = html.replaceAll('\\"', '"')
  if (!text.toLowerCase().includes('"tokencontractaddress":"' + id + '"')) return null
  const n = text.match(/"top10HoldAmountPercentage":"(\d+(?:\.\d+)?)"/)?.[1]
  return n && Number(n) <= 100 ? Number(n) : null
}
