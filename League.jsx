import { tr } from './locale.js'
import { L } from './locale.js'
import { loadText } from './storage.js'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  Check,
  Clock3,
  Medal,
  ShieldCheck,
  Timer,
  Trophy,
  X,
  ArrowRight,
  LoaderCircle,
} from 'lucide-react'
import { PumpGuide } from './Guide.jsx'
import { Passport } from './Intel.jsx'
import { passport, decisions } from './passport.js'
import './league.css'

const prompt = '提交后 1 小时内，联合曲线能完成吗？'
const usd = (value) =>
  value == null || !Number.isFinite(Number(value))
    ? '—'
    : '$' + Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(value)
const ticker = (symbol) => String(symbol || '—').replace(/^\$+/, '')
const short = (mint) => mint.slice(0, 5) + '…' + mint.slice(-5)
const time = (t) => new Date(t).toLocaleString('zh-CN', { hour12: false })
const answer = (choice) => (choice ? L('能完成', 'Yes') : L('不能完成', 'No'))

function identity() {
  let key = localStorage.getItem('mp:player')
  if (!key || !/^[a-f0-9]{64}$/.test(key)) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join(
      '',
    )
    localStorage.setItem('mp:player', key)
  }
  return key
}
async function queryLeague(wallet, path = '', body) {
  const headers = wallet ? { 'X-MemeProof-Wallet': wallet } : { 'X-MemeProof-Player': identity() }
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api/league' + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || '暂时无法读取挑战')
  return data
}

function HunterPassport({ rows }) {
  const stats = passport(rows ?? [])
  return (
    <div className="passport">
      <div className="passport-brand">
        <div className="badge">
          <Trophy size={37} strokeWidth={2.3} />
        </div>
        <div>
          <small>PROOF PASSPORT</small>
          <h2>{L('战绩护照', 'Passport')}</h2>
        </div>
      </div>
      <div className="metrics">
        {[
          [stats.accuracy, '命中率'],
          [stats.hits + ' / ' + stats.scored, '命中 / 已结算'],
          [stats.streak, '连续命中'],
          [stats.pending, '待结算'],
        ].map(([value, label]) => (
          <div key={tr(label)}>
            <strong>{rows === null ? '—' : value}</strong>
            <small>{tr(label)}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

function Result({ row, reason, open, inspect, busy }) {
  const { result, mint, symbol, deadline, checked, choice } = row
  const pending = Date.now() < deadline
  return (
    <article className="play-history">
      <div className="row">
        <button
          className="play-token"
          onClick={() => open({ id: mint, symbol, chain: 'Pump.fun', url: 'https://pump.fun/coin/' + mint })}
        >
          <span>${ticker(symbol)}</span>
          <ArrowUpRight size={17} />
        </button>
        <b className={'outcome ' + (result?.status || '')}>
          {result ? decisions[result.status] : pending ? L('进行中', 'Open') : L('等待采样', 'Pending')}
        </b>
      </div>
      <p>
        {short(mint)} · {time(checked)}
        {L(' 提交', ' Submit')}
      </p>
      <b>
        {L('我的判断 · ', 'My picks · ')}
        {answer(choice)}
      </b>
      {reason && <blockquote>{reason}</blockquote>}
      <p>
        {L('截止 ', 'Deadline ')}
        {time(deadline)}
      </p>
      {result && (
        <p>
          {result.status === 'unknown'
            ? '仅在截止后确认完成，无法判定完成时间。此题不计分。'
            : result.sample.complete
              ? '截止前确认联合曲线已完成。'
              : '截止时或之后仍未完成。'}
        </p>
      )}
      <div className="links">
        <button disabled={busy} onClick={() => inspect(mint, 'pick')}>
          <ShieldCheck size={16} />
          {L('判断凭证', 'Pick proof')}
        </button>
        {result && (
          <button disabled={busy} onClick={() => inspect(mint, 'result')}>
            <Medal size={16} />
            {L('结算凭证', 'Result proof')}
          </button>
        )}
        <a href={'https://solscan.io/account/' + row.start.address} target="_blank" rel="noreferrer">
          {L('曲线账户 ↗', 'Curve ↗')}
        </a>
      </div>
    </article>
  )
}

export default function League({ wallet, pump, open, verify, Avatar, legacy, refreshing }) {
  const [history, setHistory] = useState(null)
  const [tab, setTab] = useState('挑战广场')
  const [picking, pick] = useState(null)
  const [reason, write] = useState('')
  const [busy, spin] = useState(false)
  const [error, fail] = useState('')
  const [notice, say] = useState('')
  const [limit, more] = useState(9)
  const request = (path, body) => queryLeague(wallet, path, body)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const top = useRef(null)
  useEffect(() => {
    if (busy || picking) return
    let active = true
    queryLeague(wallet)
      .then((rows) => {
        if (active) {
          setHistory(rows)
          fail((old) => (old.startsWith('暂时无法同步战绩') ? '' : old))
        }
      })
      .catch(() => {
        if (active) fail('暂时无法同步战绩，请检查本机存储和网络后刷新。')
      })
    return () => {
      active = false
    }
  }, [refreshing, busy, wallet, picking])
  const projects = pump.filter((p) => p.complete === false && !history?.some((r) => r.mint === p.id))
  function choose(p, choice) {
    if (picking?.id !== p.id) write('')
    fail('')
    pick({ id: p.id, choice })
  }
  async function submit(e) {
    e.preventDefault()
    spin(true)
    fail('')
    say('')
    try {
      const rows = await request('', {
        mint: picking.id,
        choice: picking.choice,
        ...(wallet ? { reason: reason.trim() } : {}),
      })
      const entry = rows.find((r) => r.mint === picking.id)
      setHistory(rows)
      let message = '判断已锁定，点击「判断凭证」即可下载或复验。'
      if (!wallet && reason.trim()) {
        try {
          localStorage.setItem('mp:reason:' + entry.digest, reason.trim())
        } catch {
          message = '判断已锁定，但本机存储空间不足，理由未保存。'
        }
      }
      write('')
      pick(null)
      setTab('我的判断')
      say(message)
      top.current?.scrollIntoView({ block: 'start' })
    } catch (err) {
      fail(err.message)
    } finally {
      spin(false)
    }
  }
  async function inspect(mint, kind) {
    spin(true)
    fail('')
    try {
      const file = await request('?mint=' + encodeURIComponent(mint) + '&kind=' + kind)
      if (mounted.current) verify(file)
    } catch (err) {
      fail(err.message)
    } finally {
      spin(false)
    }
  }
  const old = Object.entries(legacy)
  return (
    <div className="league" ref={top}>
      <HunterPassport rows={history} />
      <Passport wallet={wallet} verify={verify} />
      <div className="league-controls">
        <nav>
          {['挑战广场', '我的判断'].map((t) => (
            <button
              key={tr(t)}
              disabled={busy}
              className={t === tab ? 'active' : ''}
              onClick={() => {
                setTab(t)
                say('')
                if (history) fail('')
              }}
            >
              {tr(t)} {t === '我的判断' ? history?.length : projects.length}
            </button>
          ))}
        </nav>
        <span>
          <Timer size={16} />
          {L('1 小时挑战 · 免费参与', '1h challenge · Free')}
        </span>
      </div>
      <details className="rules">
        <summary>{L('如何结算？', 'How does scoring work?')}</summary>
        <p>
          {L(
            '数据来自 Pump.fun 在播列表，行情仅供参考。每个浏览器对每个项目可提交一次。提交前核对 Solana 已最终确认的 Pump.fun 曲线账户，服务运行时每分钟尝试采样。截止前确认完成，判「能完成」。到期时或之后仍未完成，判「不能完成」。若仅在截止后看到完成，则不计分。数据缺失时等待复查。',
            'One pick per token. We sample finalized Solana curve accounts about once per minute. Completion seen by the deadline counts as yes. Incomplete at or after it counts as no. Late-only confirmation is unscored.',
          )}
        </p>
        <p>
          {L(
            '按提交顺序统计已结算判断，跳过待结算和证据不足的记录。判断与服务器签名保存在服务端，登录后理由和战绩随钱包同步。游客理由只存本机，清除站点数据会丢失游客身份。请下载凭证留存。',
            'Only settled picks count. Wallet reasons and picks sync. Guest reasons stay local. Download your receipts.',
          )}
        </p>
      </details>
      <PumpGuide />
      {notice && (
        <p role="status" className="league-success">
          {notice}
        </p>
      )}
      {error && (!picking || tab === '我的判断' || !projects.some((p) => p.id === picking.id)) && (
        <p role="alert">{error}</p>
      )}
      {tab === '挑战广场' ? (
        <>
          <div className="league-question">
            <Clock3 size={21} />
            <h3>{prompt}</h3>
          </div>
          {!projects.length && (
            <p>
              {refreshing
                ? L('正在同步在播项目…', 'Syncing live tokens…')
                : L('当前没有未参与的挑战，请稍后刷新。', 'No available challenges. Try again later.')}
            </p>
          )}
          <div className="grid">
            {projects.slice(0, limit).map((p) => {
              const current = picking?.id === p.id
              return (
                <article className={'play-card' + (current ? ' selected' : '')} key={p.id}>
                  <button className="identity" onClick={() => open(p)}>
                    <Avatar p={p} />
                    <div>
                      <strong>${ticker(p.symbol)}</strong>
                      <small>{short(p.id)}</small>
                    </div>
                    <ArrowUpRight size={18} />
                  </button>
                  <div className="play-market">
                    <div>
                      {L('市值', 'MCap')}
                      <b>{usd(p.cap)}</b>
                    </div>
                    <div>
                      {L('1h 成交额', '1h vol.')}
                      <b>{usd(p.volume1h)}</b>
                    </div>
                  </div>
                  <div className="choices">
                    {[true, false].map((v) => (
                      <button
                        key={String(v)}
                        aria-pressed={current && picking.choice === v}
                        onClick={() => choose(p, v)}
                        disabled={busy || !history}
                      >
                        {v ? <Check size={16} /> : <X size={16} />}
                        {answer(v)}
                      </button>
                    ))}
                  </div>
                  {current && (
                    <form onSubmit={submit}>
                      <textarea
                        maxLength={180}
                        value={reason}
                        disabled={busy}
                        onChange={(e) => write(e.target.value)}
                        placeholder={
                          wallet
                            ? L('写下理由（选填，随钱包同步）', 'Optional reason, synced')
                            : L('写下理由（选填，仅存本机）', 'Optional reason, local only')
                        }
                        aria-label={L('判断理由', 'Reason')}
                      />
                      <small>{L('提交后无法修改 · 按当前身份记录', 'Final once submitted')}</small>
                      {error && <p role="alert">{error}</p>}
                      <div className="row">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            pick(null)
                            fail('')
                          }}
                        >
                          {L('取消', 'Cancel')}
                        </button>
                        <button className="black" disabled={busy}>
                          {busy ? (
                            <>
                              <LoaderCircle size={16} className="spin" />
                              {L('核对中', 'Checking')}
                            </>
                          ) : (
                            <>
                              {L('锁定判断 ', 'Lock pick ')}
                              <ArrowRight size={16} />
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              )
            })}
          </div>
          {projects.length > limit && (
            <button className="load-games" onClick={() => more(limit + 9)}>
              {L('更多挑战 ', 'More challenges ')}
              <ChevronDown size={18} />
            </button>
          )}
        </>
      ) : (
        <>
          {history?.length === 0 && (
            <p>{L('还没有新判断。去挑战广场选择一个项目吧。', 'No picks yet. Choose a challenge.')}</p>
          )}
          <div className="grid">
            {history?.map((row) => (
              <Result
                key={row.digest}
                row={row}
                open={open}
                busy={busy}
                inspect={inspect}
                reason={row.reason || loadText('mp:reason:' + row.digest)}
              />
            ))}
          </div>
          {!!old.length && (
            <details className="rules">
              <summary>
                {L('早期本机投票 ·', 'Earlier local picks ·')} {old.length} {L('条，不计分', 'unscored')}
              </summary>
              {old.map(([mint, value]) => (
                <p key={mint}>
                  {mint} · {value}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </div>
  )
}
