import { currentWallet } from './auth.js'
import { outcome, windowMs } from './settlement.js'
import { inspectReceipt } from './receipt.js'
export { outcome, windowMs }
import { accountBytes, derive, validAddress } from './solana.js'
import { createHash } from 'node:crypto'
import { signSnapshot } from './seal.js'

// https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump.json
const program = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
const discriminator = Buffer.from([23, 183, 248, 55, 96, 216, 172, 96])

export function curveAddress(mint) {
  return derive(program, 'bonding-curve', mint)
}

export function readCurve(account) {
  const bytes = accountBytes(account, program)
  if (!bytes) return null
  // 8-byte discriminator followed by five u64 reserve/supply fields.
  if (!bytes.subarray(0, 8).equals(discriminator) || bytes.length < 81 || bytes[48] > 1) return null
  return bytes[48] === 1
}

export async function sampleCurves(mints, rpc) {
  const addresses = await Promise.all(mints.map(curveAddress))
  const { value, context } = await rpc('getMultipleAccounts', [
    addresses,
    { encoding: 'base64', commitment: 'finalized' },
  ])
  if (!Number.isSafeInteger(context?.slot) || context.slot <= 0 || value?.length !== addresses.length)
    throw Error('链上采样不完整')
  const time = await rpc('getBlockTime', [context.slot])
  if (!Number.isSafeInteger(time) || time <= 0) throw Error('区块时间不可用')
  return new Map(
    mints.map((mint, index) => [
      mint,
      {
        address: addresses[index],
        slot: context.slot,
        time: time * 1000,
        complete: readCurve(value[index]),
      },
    ]),
  )
}

export function createLeague(db, { projects, rpc, now = Date.now }) {
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS picks(
      player TEXT NOT NULL, mint TEXT NOT NULL, created INTEGER NOT NULL,
      pick TEXT NOT NULL, result TEXT, lastCheck INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(player,mint)
    );
    CREATE INDEX IF NOT EXISTS player_picks ON picks(player,created DESC);
    CREATE INDEX IF NOT EXISTS active_picks ON picks(lastCheck) WHERE result IS NULL;`)
  const pending = db.prepare(
    'SELECT player,mint,pick FROM picks WHERE result IS NULL ORDER BY lastCheck LIMIT 500',
  )
  const touch = db.prepare('UPDATE picks SET lastCheck=? WHERE player=? AND mint=? AND result IS NULL')
  const finish = db.prepare('UPDATE picks SET result=? WHERE player=? AND mint=? AND result IS NULL')
  const insert = db.prepare('INSERT OR IGNORE INTO picks(player,mint,created,pick) VALUES(?,?,?,?)')
  const existing = db.prepare('SELECT 1 FROM picks WHERE player=? AND mint=?')
  const history = db.prepare(`SELECT json_extract(pick,'$.payload') AS payload,
    json_extract(pick,'$.digest') AS digest, json_extract(result,'$.payload') AS result
    FROM picks WHERE player=? ORDER BY created DESC,rowid DESC`)
  const findReceipts = db.prepare('SELECT pick,result FROM picks WHERE player=? AND mint=?')
  function list(player) {
    return history.all(player).map((row) => {
      const { payload, digest, result } = row
      const { symbol, mint, checked, deadline, choice, start } = JSON.parse(payload)
      return {
        symbol,
        mint,
        checked,
        deadline,
        choice,
        start,
        digest,
        result: result ? JSON.parse(result) : null,
      }
    })
  }
  function receipt(player, mint, kind) {
    const row = findReceipts.get(player, mint)
    if (!row || !['pick', 'result'].includes(kind) || !row[kind]) throw Error('暂未找到这份凭证')
    const r = JSON.parse(row[kind])
    const { snapshot } = inspectReceipt(r)
    if (
      snapshot.mint !== mint ||
      snapshot.kind !== 'league-' + kind ||
      (kind === 'result' && snapshot.prediction !== JSON.parse(row.pick).digest)
    )
      throw Error('记录不一致')
    return r
  }
  async function submit(player, mint, choice) {
    if (typeof choice !== 'boolean' || !validAddress(mint)) throw Error('请选择一个有效的挑战')
    if (existing.get(player, mint)) throw Error('本机已提交该项目的判断')
    const p = (await projects()).find((item) => item.id === mint && item.complete === false)
    if (!p) throw Error('该挑战已关闭，请刷新列表')
    const start = (await sampleCurves([mint], rpc)).get(mint)
    const checked = now()
    if (start.complete === true) throw Error('联合曲线已完成，不能再参与')
    if (start.complete !== false || checked - start.time > 90000 || start.time > checked)
      throw Error('未取得近期已确认的链上状态，请稍后重试')
    const pick = signSnapshot({
      kind: 'league-pick',
      rule: 'pump-curve-1h/v1',
      mint,
      symbol: p.symbol,
      checked,
      deadline: checked + windowMs,
      choice,
      start,
    })
    if (!insert.run(player, mint, checked, JSON.stringify(pick)).changes)
      throw Error('本机已提交该项目的判断')
    return list(player)
  }
  async function scan() {
    const rows = pending.all()
    const unique = [...new Set(rows.map((r) => r.mint))].slice(0, 100)
    if (!unique.length) return
    const samples = await sampleCurves(unique, rpc)
    for (const row of rows) {
      const sample = samples.get(row.mint)
      if (!sample) continue
      const checked = now()
      touch.run(checked, row.player, row.mint)
      if (sample.time > checked) continue
      let saved, pick
      try {
        saved = JSON.parse(row.pick)
        pick = JSON.parse(saved.payload)
      } catch {
        continue
      }
      if (pick?.mint !== row.mint || !pick.start || pick.kind !== 'league-pick') continue
      const digest = saved.digest
      const status = outcome(pick, sample)
      if (status) {
        try {
          inspectReceipt(saved)
        } catch {
          console.warn('跳过无法通过签名核对的历史判断')
          continue
        }
        const result = signSnapshot({
          ...pick,
          kind: 'league-result',
          prediction: digest,
          submitted: pick.checked,
          checked,
          sample,
          status,
        })
        finish.run(JSON.stringify(result), row.player, row.mint)
      }
    }
  }
  let active
  function tick() {
    if (!active)
      active = scan().finally(() => {
        active = null
      })
    return active
  }
  return { submit, list, receipt, tick }
}

export async function handleLeague(req, res, league, url) {
  const fail = (status, error) => {
    res.statusCode = status
    res.end(JSON.stringify({ error }))
  }
  const token = req.headers['x-memeproof-player']?.match(/^([a-f0-9]{64})$/)?.[1]
  const address = currentWallet(req)
  if (req.headers['x-memeproof-wallet'] && req.headers['x-memeproof-wallet'] !== address) return fail(401, '登录状态已变化，请刷新页面')
  if (!token && !address) return fail(401, '缺少本机身份')
  const player = createHash('sha256').update(address ? 'wallet:196:' + address : token).digest('hex')
  try {
    if (req.method === 'GET') {
      const mint = url.searchParams.get('mint')
      return res.end(
        JSON.stringify(
          mint ? league.receipt(player, mint, url.searchParams.get('kind')) : league.list(player),
        ),
      )
    }
    if (req.method !== 'POST') return fail(405, '请求方式不支持')
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415, '仅支持 JSON')
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > 512) return fail(413, '请求过大')
      chunks.push(chunk)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString())
    if (
      !body ||
      typeof body !== 'object' ||
      Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, 'choice') ||
      !Object.hasOwn(body, 'mint')
    )
      return fail(400, '仅接受项目地址和判断')
    res.end(JSON.stringify(await league.submit(player, body.mint, body.choice)))
  } catch (err) {
    const message = err instanceof SyntaxError ? '请求格式错误' : err.message
    fail(422, /^[\u4e00-\u9fff]/.test(message) ? message : '无法读取节点或判断记录，请稍后再试')
  }
}
