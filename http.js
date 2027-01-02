import { share } from './proof-cache.js'
import { count } from './transparency.js'
import { sync } from './cloud.js'
import { auth } from './auth.js'
import { isIP } from 'node:net'
import { validAddress, validSignature } from './solana.js'

const digest = /^0x[0-9a-f]{64}$/
const address = /^0x[0-9a-f]{40}$/i
const routes = {
  story: (q) => /^0x[0-9a-f]{40}$/.test(q) || validAddress(q),
  shared: (q) => digest.test(q),
  pulse: (q) => !q,
  usage: (q) => !q,
  claims: (q) => !q || validAddress(q),
  library: (q) => !q,
  original: (q) => digest.test(q),
  quote: (q) => digest.test(q),
  candles: (q) => {
    const [id, period, ...rest] = q.split(':')
    return !rest.length && ['hour', 'day'].includes(period) && (address.test(id) || validAddress(id))
  },
  market: (q) => address.test(q) || validAddress(q),
  buybacks: (q) => !q || ['24h', '7d', '30d', 'all'].includes(q),
  radar: (q) => !q,
  universe: (q) => !q,
  action: (q) => /^0x[0-9a-f]{40}:0x[0-9a-f]{64}$/i.test(q),
  wallets: (q) => !q || address.test(q),
  funds: (q) => address.test(q),
  layer: (q) => address.test(q),
  native: (q) => address.test(q),
  okx: (q) => !q,
  dna: validAddress,
  statement: validAddress,
  archive: (q) => !q || digest.test(q),
  transaction: (q) => /^0x[a-f0-9]{64}$/i.test(q),
  stored: (q) => digest.test(q),
  anchor: (q) => /^0x[0-9a-f]{64}(:0x[0-9a-fA-F]{64})?$/.test(q),
  proof: (q) => validAddress(q) || address.test(q),
  report: (q) => {
    const parts = q.split(':')
    return validAddress(parts[0]) && (parts.length === 1 || (parts.length === 2 && validSignature(parts[1])))
  },
  search: (q) => q.length > 0 && q.length <= 80 && !/[\u0000-\u001F\u007F]/.test(q),
  watch: (q) => !q || validAddress(q),
  events: (q) => {
    const [id, page, ...extra] = q.split(':')
    return validAddress(id) && /^\d{1,5}$/.test(page) && !extra.length
  },
  ...Object.fromEntries(
    [
      'stats',
      'alerts',
      'passport',
      'alertproof',
      'seen',
      'sync',
      'auth',
      'health',
      'pump',
      'coverage',
      'x',
      'block',
      'cto',
      'posts',
      'recheck',
      'signer',
      'league',
    ].map((k) => [k, (q) => q === '']),
  ),
}

export function route(method, raw) {
  if (typeof raw !== 'string' || raw.length > 1200 || !/^\/[a-z]+(?:\?[^#]*)?$/.test(raw))
    return { error: 404 }
  const url = new URL(raw, 'http://localhost')
  const name = url.pathname.slice(1)
  if (!Object.hasOwn(routes, name)) return { error: 404 }
  const post = method === 'POST'
  if (
    post
      ? !['pulse', 'shared', 'recheck', 'league', 'anchor', 'auth', 'sync', 'seen'].includes(name)
      : !['GET', 'HEAD'].includes(method) || ['pulse', 'seen', 'recheck'].includes(name)
  )
    return { error: 405 }
  const params = url.searchParams
  if ([...params.keys()].some((k) => params.getAll(k).length !== 1)) return { error: 400 }
  if (name === 'league' && !post && params.size > 0) {
    if (
      params.size !== 2 ||
      !validAddress(params.get('mint')) ||
      !['pick', 'result'].includes(params.get('kind'))
    )
      return { error: 400 }
  } else if (params.size && (!params.has('q') || params.size !== 1 || !params.get('q'))) return { error: 400 }
  const q = params.get('q') || ''
  if (post && ['shared', 'anchor'].includes(name) && !params.size) return { name, q, url }
  if (post && params.size) return { error: 400 }
  if (!routes[name](q)) return { error: 400 }
  return { name, q, url }
}

export function clientAddress(req, trustCloudflare = false) {
  const ip = req.headers['cf-connecting-ip']
  return trustCloudflare && typeof ip === 'string' && isIP(ip) ? ip : req.socket.remoteAddress || 'local'
}

export function createLimiter({ now = Date.now, maxPeers = 4096, limit = 240, concurrency = 16 } = {}) {
  const counters = new Map()
  let inFlight = 0,
    reset = now() + 60000
  return (ip, cost) => {
    if (now() >= reset) {
      reset = now() + 60000
      counters.clear()
    }
    if (inFlight >= concurrency || (!counters.has(ip) && counters.size >= maxPeers)) return null
    const used = (counters.get(ip) || 0) + cost
    if (used > limit) return null
    counters.set(ip, used)
    inFlight++
    let released = false
    return () => {
      if (!released) {
        released = true
        inFlight--
      }
    }
  }
}

export function apiHandler({
  api,
  personal,
  league,
  recheck,
  local = false,
  signer,
  trustCloudflare = false,
}) {
  const acquire = createLimiter()
  // Keep sign-out available even when several token pages are still loading.
  const session = createLimiter({ limit: 120, concurrency: 8 })
  const validation = createLimiter({ limit: 20, concurrency: 5 })
  const publicFeed = createLimiter({ limit: 30, concurrency: 4 })
  return async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    const send = (code, value) => {
      res.statusCode = code
      res.end(JSON.stringify(value))
    }
    const { name, q, url, error } = route(req.method, req.url)
    if (error) return send(error, { error: '请求方式、地址或参数不正确' })
    if (name === 'health')
      return send(200, { app: 'MemeProof', version: process.env.RENDER_GIT_COMMIT?.slice(0, 8), mode: 'web' })
    if (req.headers['sec-fetch-site'] === 'cross-site') return send(403, { error: '请从本站发起请求' })
    if (
      req.method === 'POST' &&
      Number(req.headers['content-length']) >
        (name === 'shared'
          ? 260000
          : name === 'sync'
            ? 1000000
            : name === 'league'
              ? req.headers['x-memeproof-wallet']
                ? 2048
                : 512
              : 12000)
    )
      return send(413, { error: '请求过大' })
    const costly =
      req.method === 'POST' ||
      [
        'story',
        'wallets',
        'funds',
        'universe',
        'action',
        'layer',
        'candles',
        'native',
        'dna',
        'passport',
        'alertproof',
        'statement',
        'anchor',
        'report',
        'proof',
        'transaction',
      ].includes(name) ||
      (name === 'claims' && q)
    const peer = clientAddress(req, trustCloudflare)
    const release =
      name === 'auth'
        ? session(peer, req.method === 'POST' ? 6 : 1)
        : ['transaction', 'recheck'].includes(name)
          ? validation(peer, 1)
          : name === 'wallets' && !q
            ? publicFeed(peer, 1)
            : acquire(peer, costly ? 12 : 1)
    if (!release) {
      res.setHeader('Retry-After', '60')
      return send(429, { error: '请稍后再试' })
    }
    try {
      if (name === 'pulse') {
        const evt = req.headers['x-mp-event'],
          id = req.headers['x-mp-visit']
        if (
          req.headers['sec-fetch-site'] !== 'same-origin' ||
          !['card', 'visit'].includes(evt) ||
          (evt === 'visit' && !/^[a-f0-9-]{36}$/.test(id))
        )
          return send(400, {})
        await count(evt, evt === 'visit' ? id : null)
        return send(200, {})
      }
      const event = {
        story: 'lookup',
        search: 'lookup',
        recheck: 'verify',
        transaction: 'verify',
        passport: 'passport',
        shared: req.method === 'POST' ? 'share' : null,
      }[name]
      if (event && req.method !== 'HEAD' && req.headers['x-mp-check'] !== 'smoke') {
        res.once?.('finish', () => {
          if (res.statusCode === 200) count(event).catch(() => {})
        })
      }
      if (name === 'shared') return await share(req, send, q)
      const useLocal = local && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      if (!useLocal) {
        if (name === 'watch') return send(200, { localOnly: true, rows: [] })
        if (name === 'events' || (name === 'archive' && !q)) return send(200, [])
        if (name === 'archive' || (name === 'anchor' && req.method !== 'POST'))
          return send(404, { error: '请导入已下载的原件' })
      }
      if (['alerts', 'passport', 'alertproof', 'seen'].includes(name)) return await personal(req, send, name)
      if (name === 'sync') return await sync(req, send)
      if (name === 'auth')
        return await auth(req, res, (code, data) => {
          if (code === 200 && data?.address && req.method === 'POST')
            count('login', data.address).catch(() => {})
          send(code, data)
        })
      if (name === 'signer') return send(200, signer)
      if (name === 'league') return await league(req, res, url)
      if (name === 'recheck' || (name === 'anchor' && req.method === 'POST'))
        return await recheck(req, res, name)
      return send(200, await api(name, q, useLocal))
    } catch {
      if (!res.headersSent) send(502, { error: '数据源暂不可用，或未找到可核对的记录。' })
      else res.end()
    } finally {
      release()
    }
  }
}
