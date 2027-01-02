import { tr } from './locale.js'
import { L } from './locale.js'
import { ShareProof } from './PublicProof.jsx'
import { verifiedBlock, issuer } from './specimens.js'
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
            <ShieldCheck />
            {L('X Layer 后量子代币存证库', 'X Layer post-quantum proofs')}
          </h2>
          <b>
            {new Set(files.map((f) => f.token)).size}
            {L(' 个代币 · ', '  tokens · ')}
            {files.length}
            {L(' 份记录', '  records')}
          </b>
        </div>
        <p>
          {L(
            '量子猫与 Fartcoin 的 ML-DSA-65 凭证可在主网只读复验，无需连接钱包。存证核对记录完整性，不代表代币安全。行情独立更新。',
            'Check Quantum Cat and Fartcoin on mainnet without a wallet. ML-DSA-65 verifies record integrity. Token safety is not certified. Quotes update separately.',
          )}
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
                {tr(t)}
              </button>
            ))}
          </div>
          <label>
            <Search size={16} />
            <input
              type="search"
              value={query}
              placeholder={L('搜索名称、代币地址或交易哈希', 'Name, address or transaction')}
              aria-label={L('搜索存证', 'Find proof')}
              onChange={(e) => {
                search(e.target.value)
                more(2)
              }}
            />
          </label>
        </div>
        {!matches.length && (
          <p>{ready ? L('没有匹配的存证', 'No matching proofs') : error || '正在读取存证…'}</p>
        )}
        <div className="specimens">
          {matches.slice(0, limit).map((m) => (
            <Specimen
              key={[m.digest, m.token, m.kind, m.txid, m.addr, m.block].join(':')}
              {...{ m, verify, copy, Avatar, usd, time: data?.time }}
            />
          ))}
        </div>
        {matches.length > limit && (
          <button className="heat-more" onClick={() => more(limit + 6)}>
            {L('查看更多 ↓', 'More ↓')}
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
          <BarChart3 />
          {L(' 平台数据', ' Platform data')}
        </h2>
        <button onClick={refresh}>{L('刷新 ↻', 'Refresh ↻')}</button>
      </div>
      <div className="stat-grid">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k}>
            <small>{tr(label)}</small>
            <strong>{data?.[k]?.toLocaleString() ?? '—'}</strong>
          </div>
        ))}
      </div>
      <p role="status">
        {error} {data && '统计于 ' + new Date(data.time).toLocaleString('zh-CN')}{' '}
        {data?.stale ? L(' · 采集延迟，显示上次结果', ' · Feed delayed') : ''}
        {L(' · 每分钟刷新 · — 表示暂缺数据', ' · Updates each minute · — unavailable')}
      </p>
      <details>
        <summary>{L('这些数字如何统计？', 'How are figures calculated?')}</summary>
        <p>
          {L(
            '项目、承诺和创建钱包来自当前采集器最近 500 条项目记录中可识别的公开声明，按项目最新版本统计，重启后重新采集。创建钱包按地址去重，不代表身份认证。',
            'Counts cover recognized public claims in the latest window of up to 500 profiles. The window rebuilds on restart. Creator addresses do not establish identity.',
          )}
        </p>
        <p>
          {L(
            '挑战身份按已提交判断的钱包或游客标识去重，不等于独立真人。有效结算仅含命中和未命中。签名凭证从看板上线起按摘要去重，含公开样本与自动采集。主网存证仅计经本站核对的不同摘要，不含模拟。计数属于服务活动，不能证明外部用户规模。',
            'Players are guest or wallet identifiers. Settled picks exclude unknowns. Signed files include samples and automatic collection. Deployments count confirmed distinct digests only. These totals do not establish user numbers.',
          )}
        </p>
      </details>
    </div>
  )
}
function Specimen({ m, verify, copy, Avatar, usd, time }) {
  const { digest, token, symbol, kind } = m
  const cat = kind === 'native',
    tx =
      /^0x[a-f0-9]{40}$/i.test(m.addr) &&
      /^0x[a-f0-9]{64}$/i.test(m.txid) &&
      Number.isSafeInteger(m.block) &&
      m.block > 0
        ? m
        : null
  const name =
    digest === fartDigest
      ? 'fartcoin'
      : digest === '0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a'
        ? 'cat'
        : digest
  const [receipt, save] = useState(null),
    [problem, warn] = useState(''),
    [network, show] = useState(null),
    [quote, update] = useState({})
  useEffect(() => {
    let ok = true
    fetch('/api/original?q=' + digest, { signal: AbortSignal.timeout(18000) })
      .then((r) => r.json())
      .then((file) => {
        const { fingerprint, snapshot } = inspectReceipt(file)
        checkFingerprint(fingerprint, issuer)
        if (
          file.digest !== digest ||
          snapshot.kind !== kind ||
          (cat ? snapshot.token : snapshot.mint) !== token
        )
          throw Error()
        if (ok) save(file)
      })
      .catch(() => {
        if (ok) warn('凭证校验失败')
      })
    return () => {
      ok = false
    }
  }, [digest, cat, kind, token])
  useEffect(() => {
    let ok = true
    fetch('/api/quote?q=' + digest, { signal: AbortSignal.timeout(18000) })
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
    show({ busy: true, text: L('复验中…', 'Checking…') })
    try {
      const { publicKey, signature } = receipt
      const r = await fetch('/api/recheck', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ publicKey, signature, digest, txid: tx?.txid }),
        signal: AbortSignal.timeout(40000),
      })
      const a = await r.json()
      if (!r.ok) throw Error()
      verifiedBlock(a, tx)
      show({
        confirmed: Boolean(tx),
        text:
          L('主网验签通过 · 区块 #', 'Mainnet signature verified · Block #') +
          a.height +
          (tx ? L(' · 合约已匹配', ' · Matched') : L(' · 未核对部署', ' · Unchecked')),
      })
    } catch {
      show({ text: L('复验未通过或节点暂不可用，请重试', 'Verification failed or node unavailable. Retry.') })
    }
  }

  return (
    <article id={name} className={cat ? 'native-card' : 'pump-card'}>
      <div className="token-heading">
        <Avatar p={{ id: token, symbol, img: quote.img }} />
        <div>
          <small>{cat ? L('X Layer · 原生资产', 'X Layer native') : 'Pump.fun · Solana'}</small>
          <h3>
            <a href={'/token/' + (cat ? 'xlayer/' : 'solana/') + token}>{symbol} ↗</a>
          </h3>
        </div>
        <span>
          {tx && receipt && network?.confirmed
            ? L('✓ 已确认', '✓ Confirmed')
            : tx
              ? L('回执待复验', 'Recheck receipt')
              : L('回执待核对', 'Pending')}
        </span>
      </div>
      <button className="lib-address" onClick={() => copy(token)} title={L('复制代币地址', 'Copy address')}>
        <span>
          {cat ? L('代币合约', 'Token') : 'Mint'} · {token}
        </span>
        <Copy size={14} />
      </button>
      <div className="lib-ticker">
        <div>
          <small>{L('价格', 'Price')}</small>
          <b>
            {quote.price > 0
              ? '$' +
                Number(quote.price.toPrecision(5)).toLocaleString('en-US', { maximumSignificantDigits: 5 })
              : '—'}
          </b>
        </div>
        <div>
          <small>{L('市值', 'MCap')}</small>
          <b>{usd(quote.cap)}</b>
        </div>
        <div>
          <small>{L('24h 成交额', '24h vol.')}</small>
          <b>{usd(quote.volume)}</b>
        </div>
      </div>
      <div className="row lib-meta">
        <small>
          {quote.at
            ? '行情采集 ' + new Date(quote.at).toLocaleTimeString('zh-CN')
            : L('行情暂缺', 'No quote')}
        </small>
        <a href={link} target="_blank" rel="noreferrer">
          {L('看 K 线 ↗', 'Chart ↗')}
        </a>
      </div>
      <p>
        {tx ? 'X Layer · 区块 #' + tx.block : L('尚无确认回执', 'Unconfirmed')} ·{' '}
        {problem || (receipt ? L('ML-DSA-65 验签通过', 'ML-DSA-65 verified') : L('校验中…', 'Checking…'))}
      </p>
      <div className="guide-actions">
        <button className="check-chain" disabled={!receipt || network?.busy} onClick={recheck}>
          {L('主网复验', 'Verify on mainnet')}
        </button>
        {tx && (
          <a href={'https://www.oklink.com/x-layer/tx/' + tx.txid} target="_blank" rel="noreferrer">
            {L('查看交易 ↗', 'Transaction ↗')}
          </a>
        )}
        {receipt && <button onClick={() => download(receipt)}>{L('下载 JSON ↓', 'Save JSON ↓')}</button>}
      </div>
      {network && <p role="status">{network.text}</p>}
      <details>
        <summary>{L('存证详情与原件', 'Proof & original')}</summary>
        {tx && (
          <>
            <ShareProof txid={tx.txid} />
            <p>{L('存证合约（与代币地址不同）', 'Proof contract (separate from token)')}</p>
            <code>{tx.addr}</code>
            <p>{L('部署交易', 'Deployment')}</p>
            <code>{tx.txid}</code>
          </>
        )}
        <p>{L('签名快照摘要', 'Snapshot digest')}</p>
        <code>{digest}</code>
        {receipt && (
          <button className="black" onClick={() => verify(receipt)}>
            {L('查看原件', 'Open original')}
          </button>
        )}
        {s && (
          <details>
            <summary>
              {L('展开快照 · ', 'Expand · ')}
              {new Date(s.checked).toLocaleString('zh-CN')}
            </summary>
            {cat ? (
              <NativeInfo s={s} />
            ) : (
              <>
                <p>
                  {L('创建钱包 ', 'Creator ')}
                  {s.creator}
                </p>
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
