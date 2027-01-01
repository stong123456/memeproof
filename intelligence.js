import { observation } from './layer.js'
const layerId=id=>/^0x[0-9a-f]{40}$/i.test(id)
const normalize=id=>layerId(id)?id.toLowerCase():id
const monitored=id=>layerId(id)||validAddress(id)
import { createHash } from 'node:crypto'
import { pool } from './cloud.js'
import { currentWallet } from './auth.js'
import { passport } from './passport.js'
import { extract, evaluateClaim } from './claims.js'
import { validAddress } from './solana.js'
import { pumpCoin } from './providers.js'
import { signSnapshot } from './seal.js'
import { fromPage } from './collector.js'

const hash = (value) => createHash('sha256').update(value).digest('hex')
const day = 86400000
export function score(rows) {
  const negative = rows.filter((r) => r.choice === false && ['hit', 'miss'].includes(r.result?.status))
  return {
    ...passport(rows),
    negative: negative.length,
    avoided: negative.filter((r) => r.result.status === 'hit').length,
    unknown: rows.filter((r) => r.result?.status === 'unknown').length,
    recent: passport(rows.filter((r) => r.checked >= Date.now() - 30 * day)),
    commitment: hash(JSON.stringify(rows.map((r) => [r.digest, r.result]))),
  }
}
export async function dna(id, api, read) {
  let p = await api('pump')
    .then((list) => list.find((x) => x.id === id))
    .catch(() => null)
  if (!p) p = pumpCoin(await fromPage(id))
  if (!p || p.id !== id) throw Error()
  const url =
    'https://frontend-api-v3.pump.fun/coins-v2/user-created-coins/' +
    p.creator +
    '?limit=30&offset=0&includeNsfw=false'
  const data = await read(url).catch(() => null)
  const coins = (data?.coins || []).map(pumpCoin).filter((x) => x?.creator === p.creator && x.id !== id)
  const selected = [...new Map([p, ...coins].map((x) => [x.id, x])).values()].slice(0, 30)
  const projects = await Promise.all(
    selected.map(async (x) => {
      const claims = extract(x.description)
      const proof =
        claims.some((c) => ['mint', 'freeze'].includes(c.key)) && selected.indexOf(x) < 5
          ? await api('proof', x.id).catch(() => null)
          : null
      return {
        mint: x.id,
        symbol: x.symbol,
        complete: x.complete,
        source: x.url,
        claims: claims.map((c) => ({
          ...c,
          quote: c.quote.slice(0, 500),
          ...evaluateClaim(c, { ...proof, live: x.live }, Date.now()),
        })),
      }
    }),
  )
  const all = projects.flatMap((x) => x.claims)
  return signSnapshot({
    kind: 'dna',
    mint: id,
    creator: p.creator,
    checked: Date.now(),
    projects,
    source: url,
    total: data?.count ?? null,
    verified: all.filter((c) => c.status === '状态已核实').length,
    claimsCount: all.length,
    completed: projects.filter((x) => x.complete === true).length,
  })
}

export function changes(prev, s) {
  const now = s.checked
  const events = []
  function add(title, text, source, at = now) {
    events.push({ title, text: text.slice(0, 500), source, at })
  }
  const old = prev?.claims || []
  const current = s.claims || []
  const key = (c) => c.kind + c.quote
  for (const c of current) {
    const before = old.find((x) => key(x) === key(c))
    if (!before) add(prev ? '新增承诺' : '首次收录', c.quote, s.source)
    else if (c.status !== before.status) add('核验更新 · ' + c.status, c.quote, s.source)
  }
  for (const c of old) if (!current.some((x) => key(x) === key(c))) add('简介已移除或改写', c.quote, s.source)
  const posts = structuredClone(prev?.posts || {})
  for (const t of s.social.posts.filter((t) => t.mentionsMint && t.claims.length)) {
    if (!posts[t.source] || posts[t.source].text !== t.text)
      add(posts[t.source] ? 'X 公告变更' : 'X 承诺收录', t.text, t.source)
    posts[t.source] = {
      missing: posts[t.source]?.missing,
      text: t.text.slice(0, 6000),
      claims: t.claims.map((c) => ({ deadline: c.deadline, quote: c.quote.slice(0, 500) })),
    }
  }
  const seen = new Set(prev?.seen || [])
  for (const t of s.wallet.txs) {
    if (t.signed && t.delta.startsWith('-') && !seen.has(t.signature)) {
      add(
        '创建者签名 · 持仓减少',
        t.delta + ' 原始单位，可能包含转账、销毁或锁仓，不能直接认定卖出。',
        'https://solscan.io/tx/' + t.signature,
      )
      seen.add(t.signature)
    }
  }
  return {
    symbol: s.symbol,
    creator: s.creator,
    claims: current,
    posts: Object.fromEntries(Object.entries(posts).slice(-30)),
    seen: [...seen].slice(-300),
    checked: now,
    limited: s.social.limited,
    errors: s.wallet.errors,
    events: [...events, ...(prev?.events || [])].slice(0, 60),
  }
}
async function scan(api, row) {
  if(layerId(row.mint)){
    const s=JSON.parse((await api('layer',row.mint)).payload)
    if(s.token!==row.mint || s.chain!==196 || s.checked<=row.body?.checked || (!s.state&&!s.profileRead))return
    const body=observation(row.body,s)
    await pool.query('update mp.observations set body=$2 where mint=$1 and scanned=$3',[row.mint,body,row.scanned])
    return
  }
  const s = JSON.parse((await api('report', row.mint)).payload)
  if (
    s.mint !== row.mint ||
    s.creator !== s.wallet.creator ||
    typeof s.description !== 'string' ||
    s.checked <= row.body?.checked
  )
    return
  if (s.sourceStatus) s.claims = extract(s.description).map((c) => ({ ...c, status: '待核实' }))
  const body = changes(row.body.checked ? row.body : null, s)
  const urls = Object.keys(body.posts).filter(
    (u) => /^https:\/\/x\.com\/\w+\/status\/\d+$/.test(u) && !body.posts[u].missing,
  )
  if (urls.length) {
    const u = urls[Math.floor(Date.now() / 300000) % urls.length]
    try {
      const response = await fetch(u.replace('https://x.com/', 'https://api.fxtwitter.com/'), {
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
      })
      if (response.status === 404 && (await response.json()).code === 404) {
        body.posts[u].missing = true
        body.events.unshift({
          at: Date.now(),
          title: 'X 原帖暂不可见',
          text: '镜像返回 404，可能已删除或受限，请核对原帖。',
          source: u,
        })
      } else await response.body?.cancel()
    } catch {}
  }
  await pool.query('update mp.observations set body=$2 where mint=$1 and scanned=$3', [
    row.mint,
    body,
    row.scanned,
  ])
}
export async function sweep(api) {
  const result = await pool.query(
    "select distinct x->>'id' mint from mp.profiles cross join lateral jsonb_array_elements(saved) x",
  )
  const ids = [...new Set(result.rows.map((r) => normalize(r.mint)).filter(monitored))]
  if (!ids.length) return
  await pool.query(
    "insert into mp.observations select unnest($1::text[]),0,'{}'::jsonb on conflict do nothing",
    [ids],
  )
  const rows = await pool.query(
    'update mp.observations set scanned=$2 where mint in (select mint from mp.observations where mint=any($1::text[]) and scanned<$2::bigint-300000 order by scanned limit 3 for update skip locked) returning *',
    [ids, Date.now()],
  )
  await Promise.allSettled(rows.rows.map((r) => scan(api, r)))
}

export function inbox(saved, notes, rows, now) {
  const events = []
  function due(id, c, source) {
    if (c.deadline && c.deadline - day <= now && now < c.deadline && !['状态已核实','按期完成','逾期完成'].includes(c.status))
      events.push({
        mint: id,
        at: c.deadline - day,
        title: '24 小时内到期',
        text: c.quote.slice(0, 500),
        source,
        deadline: c.deadline,
      })
  }
  for (const n of notes) due(n.id, { quote: n.text, deadline: Date.parse(n.date + 'T23:59:59+08:00') }, n.url)
  for (const { mint, body } of rows) {
    for (const event of body.events || []) events.push({ ...event, mint })
    for (const c of body.claims || []) due(mint, c, c.source || 'https://pump.fun/coin/' + mint)
    for (const [url, t] of Object.entries(body.posts || {}))
      if (!t.missing) for (const c of t.claims) due(mint, c, url)
  }
  return events
    .sort((a, b) => b.at - a.at)
    .slice(0, 60)
    .map((e) => ({ ...e, symbol: saved.find((x) => normalize(x.id) === e.mint)?.symbol || e.mint.slice(0, 7) }))
}
export async function personal(req, send, name, league) {
  const address = currentWallet(req)
  if (!address || address !== req.headers['x-memeproof-wallet']) return send(401, { error: '请重新登录钱包' })
  if (!pool) return send(503, { error: '云数据库未连接' })
  const player = hash('wallet:196:' + address)
  const checked = Date.now()
  if (name === 'passport')
    return send(
      200,
      signSnapshot({ kind: name, checked, account: player, ...score(await league.list(player)) }),
    )
  if (name === 'seen') {
    const at = Number(req.headers['x-read-at'])
    if (!Number.isSafeInteger(at) || at > checked || at < 0) return send(400, {})
    await pool.query('update mp.profiles set read_at=greatest(read_at,$2) where player=$1', [player, at])
    return send(200, { at })
  }
  const { saved, notes, read_at } = (
    await pool.query('select saved,notes,read_at from mp.profiles where player=$1', [player])
  ).rows[0] || { saved: [], notes: [], read_at: 0 }
  const ids = saved.map((p) => normalize(p.id)).filter(monitored)
  const { rows } = await pool.query('select mint,body from mp.observations where mint=any($1::text[])', [ids])
  const events = inbox(saved, notes, rows, checked)
  const coverage = ids.map((mint) => {
    const b = rows.find((x) => x.mint === mint)?.body
    return { mint, checked: b?.checked, limited: b?.limited, errors: b?.errors }
  })
  if (name === 'alertproof') return send(200, signSnapshot({ kind: 'alerts', checked, events, coverage }))
  return send(200, { events, coverage, checked, read: Number(read_at) })
}
