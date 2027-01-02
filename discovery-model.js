import { discoverable, uniqueMarkets } from './rank.js'
import { checkFingerprint, inspectReceipt } from './receipt.js'

export const lenses = {
  all: '全部',
  fresh: '新池 24h',
  live: '直播中',
  claims: '有承诺',
  moves: '资金异动',
  proofs: '已存证',
  saved: '我的关注',
}
export const orders = {
  volume: '24h 成交额',
  volume1h: '1h 成交额',
  change1h: '1h 涨跌',
  change24h: '24h 涨跌',
  cap: '市值',
  liquidity: '流动性',
  created: '建池时间',
  trades: '24h 交易笔数',
}
export const defaults = {
  lens: 'all',
  chain: 'all',
  q: '',
  sort: 'volume',
  dir: 'desc',
  liquidity: 0,
  minCap: 0,
  mode: 'list',
}
export const thresholds = [0, 1000, 10000, 100000, 1000000, 10000000]
const addressKey = (id) => (/^0x/i.test(id) ? id.toLowerCase() : id)
const evm = (id) => /^0x[a-f0-9]{40}$/i.test(id)
const valid = (id) => typeof id === 'string' && (evm(id) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id))

export function readFilters(hash) {
  const params = new URLSearchParams(hash.split('?')[1] || '')
  const filters = { ...defaults }
  for (const [key, value] of params) {
    if (key === 'q') filters.q = value.slice(0, 90)
    if (key === 'lens' && Object.hasOwn(lenses, value)) filters.lens = value
    if (key === 'sort' && Object.hasOwn(orders, value)) filters.sort = value
    if (key === 'chain' && ['all', 'x', 'sol'].includes(value)) filters.chain = value
    if (key === 'dir' && value === 'asc') filters.dir = value
    if (key === 'mode' && value === 'cards') filters.mode = value
    if (['minCap', 'liquidity'].includes(key) && thresholds.includes(Number(value)))
      filters[key] = Number(value)
  }
  return filters
}
export function radarHash(filters) {
  const params = new URLSearchParams()
  for (const key of Object.keys(defaults)) if (filters[key] !== defaults[key]) params.set(key, filters[key])
  return '#radar' + (params.size ? '?' + params : '')
}

export function walletRows(receipt, pin) {
  const { snapshot: s, fingerprint } = inspectReceipt(receipt)
  if (!checkFingerprint(fingerprint, pin)) throw Error('缺少签名指纹')
  if (
    s.kind !== 'statement' ||
    s.chain !== 196 ||
    s.section !== 'wallets' ||
    s.token !== '' ||
    !Array.isArray(s.board) ||
    !s.board.every(
      (row) =>
        typeof row?.mint === 'string' &&
        evm(row.mint) &&
        typeof row.symbol === 'string' &&
        Number.isFinite(Number(row.total)) &&
        row.total != null &&
        Array.isArray(row.tags) &&
        row.tags.every((tag) => typeof tag === 'string') &&
        Array.isArray(row.sales),
    )
  )
    throw Error('资金异动凭证无效')
  return s
}

// Bind evidence to a chain address. Never join symbols, silently sum pools or treat missing values as zero.
export function radarRows(db, errors, saved, activity) {
  const feed = (key) => (errors[key] ? null : db[key])
  const pump = feed('pump') || []
  const pools = [...(feed('coverage')?.rows || []), ...(feed('x') || [])].filter((p) => !p.directoryTime)
  const rows = new Map()
  function row(p) {
    if (!valid(p?.id) || typeof p.symbol !== 'string' || !discoverable(p)) return null
    const id = addressKey(p.id)
    if (!rows.has(id))
      rows.set(id, {
        ...p,
        id,
        chain: p.chain || (evm(id) ? 'X Layer' : 'Solana'),
        claims: [],
        proofs: [],
        saved: false,
      })
    return rows.get(id)
  }
  for (const p of uniqueMarkets([...pools, ...pump, ...(feed('okx')?.rows || [])])) row(p)
  for (const p of pump) {
    const current = row(p)
    if (current) Object.assign(current, { live: p.live, complete: p.complete, creator: p.creator })
  }
  // If a higher-volume token-level feed won, add only data from one known pool.
  for (const p of uniqueMarkets(pools)) {
    const current = row(p)
    if (!current || (current.pool && current.pool !== p.pool)) continue
    for (const key of [
      'pool',
      'poolLiquidity',
      'buys',
      'sells',
      'created',
      'change1h',
      'change24h',
      'sampled',
    ])
      if (current[key] == null) current[key] = p[key]
  }
  for (const p of feed('claims')?.feed || []) {
    const current = row(p)
    if (current && Array.isArray(p.claims)) current.claims = p.claims
  }
  for (const m of feed('library') || []) {
    if (!evm(m?.addr) || !/^0x[a-f0-9]{64}$/i.test(m.txid) || !Number.isSafeInteger(m.block) || m.block <= 0)
      continue
    const current = row({ id: m.token, symbol: m.symbol })
    if (current) current.proofs.push(m)
  }
  for (const item of activity?.board || []) {
    const current = row({ id: item.mint, symbol: item.symbol || item.mint.slice(0, 8) })
    if (current) current.activity = item
  }
  for (const p of saved) {
    const current = row({ id: p.id, symbol: p.symbol, chain: p.chain, img: p.img, name: p.name })
    if (current) current.saved = true
  }
  return [...rows.values()].map((p) => ({
    ...p,
    trades: Number.isSafeInteger(p.buys) && Number.isSafeInteger(p.sells) ? p.buys + p.sells : null,
  }))
}

export function selectRows(rows, filters, now = Date.now()) {
  const q = filters.q.trim().replace(/^\$/, '')
  const base = rows.filter((p) => {
    if (filters.chain !== 'all' && filters.chain !== (evm(p.id) ? 'x' : 'sol')) return false
    if (filters.minCap && !(p.cap >= filters.minCap)) return false
    if (filters.liquidity && !(p.liquidity >= filters.liquidity)) return false
    if (valid(q)) return p.id === addressKey(q)
    return (
      !q ||
      p.id.includes(addressKey(q)) ||
      [p.symbol, p.name].some((s) => s?.toLowerCase().includes(q.toLowerCase()))
    )
  })
  const choices = {
    all: base,
    fresh: base.filter((p) => p.created > now - 86400000 && p.created <= now),
    live: base.filter((p) => p.live),
    claims: base.filter((p) => p.claims.length),
    moves: base.filter((p) => p.activity),
    proofs: base.filter((p) => p.proofs.length),
    saved: base.filter((p) => p.saved),
  }
  const result = choices[filters.lens].slice().sort((a, b) => {
    const x = a[filters.sort],
      y = b[filters.sort]
    if (Number.isFinite(x) !== Number.isFinite(y)) return Number.isFinite(x) ? -1 : 1
    if (Number.isFinite(x) && x !== y) return (filters.dir === 'asc' ? 1 : -1) * (x - y)
    return a.id.localeCompare(b.id)
  })
  return { result, counts: Object.fromEntries(Object.entries(choices).map(([k, v]) => [k, v.length])) }
}

// Market API responses have already been checked against the requested network and contract.
// Keep pool measurements separate from token-wide liquidity.
export function enrich(row, quote, now = Date.now()) {
  const base = { ...row, liquidity: row.poolLiquidity }
  if (!quote?.at || now - quote.at > 180000 || quote.at > now + 60000) return base
  return {
    ...base,
    price: row.price ?? quote.price,
    cap: row.cap ?? quote.cap,
    volume: row.volume ?? quote.volume,
    change1h: row.change1h ?? quote.changes?.[1],
    change24h: row.change24h ?? quote.changes?.[3],
    liquidity: row.poolLiquidity ?? quote.liquidity,
    img: row.img || quote.img,
    quoteAt: quote.at,
  }
}
