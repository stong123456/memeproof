import { ShareProof } from './PublicProof.jsx'
import { verifiedBlock } from './specimens.js'
import { NativeInfo } from './Intel.jsx'
import React, { useEffect, useState } from 'react'
import { BarChart3, ShieldCheck } from 'lucide-react'
import { Copy, Search } from 'lucide-react'
import { inspectReceipt, checkFingerprint } from './receipt.js'
import { download } from './Verifier.jsx'
import './stats.css'
const fartDigest = '0x2d92886975630f0563cefd4be7d9236c19138b950fa38dd9dd8fa757a5212e5f'
const labels = {
  projects: '收录项目',
  claims: '承诺条目',
  creators: '创建钱包',
  players: '挑战身份',
  picks: '判断提交',
  scored: '有效结算',
  issued: '签名凭证',
  anchors: '主网存证',
}
export function Stats({ verify, copy, Avatar, usd }) {
  const [files, load] = useState([]),
    [query, search] = useState(''),
    [chain, filter] = useState('all'),
    [limit, more] = useState(2)
  const [data, set] = useState(null)
  const [error, fail] = useState('')
  async function refresh() {
    try {
      const list = await fetch('/api/library', {
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      }).then((r) => r.json())
      if (!Array.isArray(list)) throw Error()
      const order = (f) =>
        f.digest === fartDigest
          ? 1
          : f.digest === '0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a'
            ? 0
            : 2
      load(list.sort((a, b) => order(a) - order(b)))
      set({ time: Date.now() })
      fail('')
    } catch {
      fail('更新失败，请稍后刷新。')
    }
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 60000)
    return () => clearInterval(timer)
  }, [])

  const term = query.trim().toLowerCase()
  const matches = files.filter(
    (m) =>
      (chain === 'all' || chain === m.kind) &&
      [m.symbol, m.token, m.addr, m.txid, m.digest].some((v) => v?.toLowerCase().includes(term)),
  )
  const ready = files.length > 0
  useEffect(() => {
    if (ready && ['#cat', '#fartcoin'].includes(location.hash))
      document.querySelector(location.hash)?.scrollIntoView()
  }, [ready])
  return (
    <div className="proof-library">
      <div id="mainnet">
        <div className="row title">
          <h2>
            <ShieldCheck />X Layer 后量子代币存证库
          </h2>
          <b>
            {new Set(files.map((f) => f.token)).size} 个代币 · {files.length} 份记录
          </b>
        </div>
        <p>
          量子猫与 Fartcoin 的 ML-DSA-65
          凭证可在主网只读复验，无需连接钱包。存证核对记录完整性，不代表代币安全。行情独立更新。
        </p>
        <div className="library-tools">
          <div>
            {[
              ['all', '全部'],
              ['native', 'X Layer'],
              ['dna', 'Pump.fun'],
            ].map(([k, t]) => (
              <button
                key={k}
                aria-pressed={k === chain}
                onClick={() => {
                  filter(k)
                  more(2)
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <label>
            <Search size={16} />
            <input
              type="search"
              value={query}
              placeholder="搜索名称、代币地址或交易哈希"
              aria-label="搜索存证"
              onChange={(e) => {
                search(e.target.value)
                more(2)
              }}
            />
          </label>
        </div>
        {!matches.length && <p>{ready ? '没有匹配的存证' : error || '正在读取存证…'}</p>}
        <div className="specimens">
          {matches.slice(0, limit).map((m) => (
            <Specimen key={m.digest} {...{ m, verify, copy, Avatar, usd, time: data?.time }} />
          ))}
        </div>
        {matches.length > limit && (
          <button className="heat-more" onClick={() => more(limit + 6)}>
            查看更多 ↓
          </button>
        )}
      </div>
    </div>
  )
}
export function PlatformStats() {
  const [data, set] = useState(null),
    [error, fail] = useState('')
  async function refresh() {
    try {
      const r = await fetch('/api/stats', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
      const a = await r.json()
      if (!r.ok || a.digest !== fartDigest) throw Error()
      set(a)
      fail('')
    } catch {
      fail('更新失败，请稍后刷新。')
    }
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 60000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div id="stats">
      <div className="row title">
        <h2>
          <BarChart3 /> 平台数据
        </h2>
        <button onClick={refresh}>刷新 ↻</button>
      </div>
      <div className="stat-grid">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k}>
            <small>{label}</small>
            <strong>{data?.[k]?.toLocaleString() ?? '—'}</strong>
          </div>
        ))}
      </div>
      <p role="status">
        {error} {data && '统计于 ' + new Date(data.time).toLocaleString('zh-CN')}{' '}
        {data?.stale ? ' · 采集延迟，显示上次结果' : ''} · 每分钟刷新 · — 表示暂缺数据
      </p>
      <details>
        <summary>这些数字如何统计？</summary>
        <p>
          项目、承诺和创建钱包来自当前采集器最近 500
          条项目记录中可识别的公开声明，按项目最新版本统计，重启后重新采集。创建钱包按地址去重，不代表身份认证。
        </p>
        <p>
          挑战身份按已提交判断的钱包或游客标识去重，不等于独立真人。有效结算仅含命中和未命中。签名凭证从看板上线起按摘要去重，含公开样本与自动采集。主网存证仅计经本站核对的不同摘要，不含模拟。计数属于服务活动，不能证明外部用户规模。
        </p>
      </details>
    </div>
  )
}
function Specimen({ m, verify, copy, Avatar, usd, time }) {
  const { digest, token, symbol, kind } = m
  const cat = kind === 'native',
    tx = m.addr ? m : null
  const name =
    digest === fartDigest
      ? 'fartcoin'
      : digest === '0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a'
        ? 'cat'
        : digest
  const [receipt, save] = useState(null),
    [problem, warn] = useState(''),
    [network, show] = useState(''),
    [quote, update] = useState({})
  useEffect(() => {
    let ok = true
    fetch('/api/original?q=' + digest)
      .then((r) => r.json())
      .then((file) => {
        const { fingerprint, snapshot } = inspectReceipt(file)
        checkFingerprint(fingerprint, '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9')
        if (
          file.digest !== digest ||
          snapshot.kind !== kind ||
          (cat ? snapshot.token : snapshot.mint) !== token
        )
          throw Error()
        if (ok) save(file)
      })
      .catch(() => warn('凭证校验失败'))
    return () => {
      ok = false
    }
  }, [digest])
  useEffect(() => {
    let ok = true
    fetch('/api/quote?q=' + digest)
      .then((r) => r.json())
      .then((q) => {
        if (ok) update(q)
      })
      .catch(() => {
        if (ok) update({})
      })
    return () => {
      ok = false
    }
  }, [digest, time])
  const s = receipt && JSON.parse(receipt.payload)
  const link = cat ? 'https://web3.okx.com/zh-hans/token/x-layer/' + token : 'https://pump.fun/coin/' + token
  async function recheck() {
    show('复验中…')
    try {
      const { publicKey, signature } = receipt
      const r = await fetch('/api/recheck', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ publicKey, signature, digest, txid: tx?.txid }),
      })
      const a = await r.json()
      if (!r.ok) throw Error()
      verifiedBlock(a, tx)
      show('主网验签通过 · 区块 #' + a.height + (tx ? ' · 合约已匹配' : ' · 未核对部署'))
    } catch {
      show('复验未通过或节点暂不可用，请重试')
    }
  }

  return (
    <article id={name} className={cat ? 'native-card' : 'pump-card'}>
      <div className="token-heading">
        <Avatar p={{ id: token, symbol, img: quote.img }} />
        <div>
          <small>{cat ? 'X Layer · 原生资产' : 'Pump.fun · Solana'}</small>
          <h3>
            <a href={'/token/' + (cat ? 'xlayer/' : 'solana/') + token}>{symbol} ↗</a>
          </h3>
        </div>
        <span>{tx ? '✓ 已确认' : '回执待核对'}</span>
      </div>
      <button className="lib-address" onClick={() => copy(token)} title="复制代币地址">
        <span>
          {cat ? '代币合约' : 'Mint'} · {token}
        </span>
        <Copy size={14} />
      </button>
      <div className="lib-ticker">
        <div>
          <small>价格</small>
          <b>
            {quote.price > 0
              ? '$' +
                Number(quote.price.toPrecision(5)).toLocaleString('en-US', { maximumSignificantDigits: 5 })
              : '—'}
          </b>
        </div>
        <div>
          <small>市值</small>
          <b>{usd(quote.cap)}</b>
        </div>
        <div>
          <small>24h 成交额</small>
          <b>{usd(quote.volume)}</b>
        </div>
      </div>
      <div className="row lib-meta">
        <small>{quote.at ? '行情采集 ' + new Date(quote.at).toLocaleTimeString('zh-CN') : '行情暂缺'}</small>
        <a href={link} target="_blank" rel="noreferrer">
          看 K 线 ↗
        </a>
      </div>
      <p>
        {tx ? 'X Layer · 区块 #' + tx.block : '尚无确认回执'} ·{' '}
        {problem || (receipt ? 'ML-DSA-65 验签通过' : '校验中…')}
      </p>
      <div className="guide-actions">
        <button className="check-chain" disabled={!receipt || network === '复验中…'} onClick={recheck}>
          主网复验
        </button>
        {tx && (
          <a href={'https://www.oklink.com/x-layer/tx/' + tx.txid} target="_blank" rel="noreferrer">
            查看交易 ↗
          </a>
        )}
        {receipt && <button onClick={() => download(receipt)}>下载 JSON ↓</button>}
      </div>
      {network && <p role="status">{network}</p>}
      <details>
        <summary>存证详情与原件</summary>
        {tx && (
          <>
            <ShareProof txid={tx.txid} />
            <p>存证合约（与代币地址不同）</p>
            <code>{tx.addr}</code>
            <p>部署交易</p>
            <code>{tx.txid}</code>
          </>
        )}
        <p>签名快照摘要</p>
        <code>{digest}</code>
        {receipt && (
          <button className="black" onClick={() => verify(receipt)}>
            查看原件
          </button>
        )}
        {s && (
          <details>
            <summary>展开快照 · {new Date(s.checked).toLocaleString('zh-CN')}</summary>
            {cat ? (
              <NativeInfo s={s} />
            ) : (
              <>
                <p>创建钱包 {s.creator}</p>
                {s.projects.map((p) => (
                  <a key={p.mint} href={'https://pump.fun/coin/' + p.mint} target="_blank" rel="noreferrer">
                    {p.symbol} · {p.mint.slice(0, 6)}…{p.mint.slice(-6)} ↗
                  </a>
                ))}
              </>
            )}
          </details>
        )}
      </details>
    </article>
  )
}
