import { validAddress, validSignature } from './solana.js'
import { imageSources } from './images.js'
import { projectLink } from './links.js'

export const marketNumber = (n) =>
  (typeof n === 'number' || (typeof n === 'string' && n.trim() !== '')) &&
  Number.isFinite(Number(n)) &&
  Number(n) >= 0
    ? Number(n)
    : null
const text = (value, length = 256) => (typeof value === 'string' ? value.slice(0, length) : undefined)
const knownImage = (value) => imageSources(value)[0]
export function pumpCoin(x) {
  if (
    !validAddress(x?.mint) ||
    !validAddress(x.creator) ||
    typeof x.symbol !== 'string' ||
    !x.symbol.trim() ||
    typeof x.name !== 'string' ||
    (x.description != null && (typeof x.description !== 'string' || x.description.length > 25000)) ||
    x.hidden ||
    x.nsfw ||
    x.is_banned ||
    x.chain_id !== 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'
  )
    return null
  return {
    id: x.mint,
    twitter: text(x.twitter, 2048),
    live: x.is_currently_live === true,
    symbol: text(x.symbol, 80),
    name: text(x.name),
    chain: 'Pump.fun',
    url: 'https://pump.fun/coin/' + x.mint,
    img: knownImage(x.image_uri),
    description: x.description || '',
    creator: x.creator,
    tx: validSignature(x.create_tx) ? x.create_tx : undefined,
    complete: typeof x.complete === 'boolean' ? x.complete : null,
    volume1h: marketNumber(x.volume_1h_usd),
    volume: marketNumber(x.volume_24h_usd),
    cap: marketNumber(x.market_cap_usd),
    price: marketNumber(x.price_usd),
    pool: text(x.pump_swap_pool),
    time: marketNumber(x.last_trade_timestamp),
  }
}

// Changes are signed percentages. Missing observations must remain distinct from zero.
export function marketChange(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?\d+(?:\.\d+)?$/.test(value)))
    return null
  const n = Number(value)
  return Number.isFinite(n) && n >= -100 ? n : null
}
export function poolActivity(a) {
  return {
    change1h: marketChange(a.price_change_percentage?.h1),
    change24h: marketChange(a.price_change_percentage?.h24),
    volume1h: marketNumber(a.volume_usd?.h1),
    poolVolume: marketNumber(a.volume_usd?.h24),
    poolLiquidity: marketNumber(a.reserve_in_usd),
    buys: marketNumber(a.transactions?.h24?.buys),
    sells: marketNumber(a.transactions?.h24?.sells),
    created: marketNumber(Date.parse(a.pool_created_at)),
    sampled: Date.now(),
  }
}
export function pool(x, images) {
  const a = x?.attributes
  const id = x?.relationships?.base_token?.data?.id?.split('_').at(-1)
  if (!/^0x[0-9a-f]{40}$/i.test(id) || !/^0x[0-9a-f]{40}$/i.test(a?.address) || typeof a.name !== 'string')
    return null
  return {
    id,
    img: knownImage(images?.get?.(id.toLowerCase())),
    symbol: text(a.name.split(' / ')[0], 80),
    name: text(a.name),
    chain: 'X Layer',
    url: 'https://www.geckoterminal.com/x-layer/pools/' + a.address,
    volume: marketNumber(a.volume_usd?.h24),
    cap: marketNumber(a.market_cap_usd),
    price: marketNumber(a.base_token_price_usd),
    ...poolActivity(a),
    pool: a.address,
  }
}
export function pair(x) {
  if (
    x?.chainId !== 'solana' ||
    !validAddress(x.baseToken?.address) ||
    typeof x.baseToken.symbol !== 'string'
  )
    return null
  return {
    id: x.baseToken.address,
    name: text(x.baseToken.name),
    symbol: text(x.baseToken.symbol, 80),
    chain: 'Solana',
    url: projectLink(x.url) ? x.url : undefined,
    volume: marketNumber(x.volume?.h24),
    volume1h: marketNumber(x.volume?.h1),
    change1h: marketChange(x.priceChange?.h1),
    change24h: marketChange(x.priceChange?.h24),
    cap: marketNumber(x.marketCap),
    price: marketNumber(x.priceUsd),
    img: knownImage(x.info?.imageUrl),
    pool: text(x.pairAddress),
    poolVolume: marketNumber(x.volume?.h24),
    poolLiquidity: marketNumber(x.liquidity?.usd),
    buys: marketNumber(x.txns?.h24?.buys),
    sells: marketNumber(x.txns?.h24?.sells),
    created: marketNumber(x.pairCreatedAt),
    sampled: Date.now(),
    dex: text(x.dexId),
  }
}
export function takeover(x, token) {
  const name = text(x.description, 1000)
  return {
    ...(token || {
      id: x.tokenAddress,
      name,
      symbol: x.tokenAddress.slice(0, 6),
      chain: 'Solana',
      url: projectLink(x.url) ? x.url : undefined,
    }),
    img: knownImage(x.icon) || token?.img,
    claim: Date.parse(x.claimDate),
    description: name,
  }
}

// The claim feed is authoritative for the date. Quotes only enrich the rows.
export async function loadTakeovers(read) {
  const feed = await read('community-takeovers/latest/v1')
  if (!Array.isArray(feed)) throw Error('社区接管数据格式异常')
  const newest = new Map()
  for (const x of feed) {
    if (
      x?.chainId !== 'solana' ||
      !validAddress(x.tokenAddress) ||
      typeof x.claimDate !== 'string' ||
      !Number.isFinite(Date.parse(x.claimDate))
    )
      continue
    const prior = newest.get(x.tokenAddress)
    if (!prior || Date.parse(prior.claimDate) < Date.parse(x.claimDate)) newest.set(x.tokenAddress, x)
  }
  const claims = [...newest.values()]
    .sort((a, b) => Date.parse(b.claimDate) - Date.parse(a.claimDate))
    .slice(0, 30)
  if (!claims.length) return []
  let tokens = []
  try {
    const pairs = await read('tokens/v1/solana/' + claims.map((x) => x.tokenAddress).join(','))
    if (Array.isArray(pairs)) tokens = pairs.map(pair).filter(Boolean)
  } catch {
    // A market outage cannot invalidate a separately sourced takeover claim.
  }
  return claims.map((x) =>
    takeover(
      x,
      tokens.find((y) => y.id === x.tokenAddress),
    ),
  )
}
