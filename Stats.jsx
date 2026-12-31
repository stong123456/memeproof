import React, { useEffect, useState } from 'react'
import { BarChart3, ShieldCheck } from 'lucide-react'
import { Anchor } from './Background.jsx'
import { inspectReceipt, checkFingerprint } from './receipt.js'
import { download } from './Verifier.jsx'
import './stats.css'
const digest = '0x2d92886975630f0563cefd4be7d9236c19138b950fa38dd9dd8fa757a5212e5f'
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
export function Stats({ verify }) {
  const [data, set] = useState(null),
    [receipt, save] = useState(null),
    [error, fail] = useState(''),
    [problem, warn] = useState('')
  async function refresh() {
    try {
      const r = await fetch('/api/stats', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
      const a = await r.json()
      if (!r.ok || a.digest !== digest) throw Error()
      set(a)
      fail('')
    } catch {
      fail('更新失败，请稍后刷新。')
    }
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 60000)
    fetch('/mainnet.json')
      .then((r) => r.json())
      .then((file) => {
        const { fingerprint } = inspectReceipt(file)
        checkFingerprint(fingerprint, '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9')
        if (file.digest !== digest) throw Error()
        save(file)
      })
      .catch(() => warn('原件未能通过校验，请重新加载。'))
    if (['#stats', '#mainnet'].includes(location.hash))
      document.querySelector(location.hash)?.scrollIntoView()
    return () => clearInterval(timer)
  }, [])
  const tx = data?.example
  return (
    <div id="stats">
      <div className="row title">
        <h2>
          <BarChart3 /> MemeProof Stats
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
      <article id="mainnet">
        <h3>
          <ShieldCheck /> X Layer 主网存证
        </h3>
        <b>Developer DNA · Fartcoin</b>
        <p>
          这份快照收录 Fartcoin 和同一创建钱包下的另外 29
          个项目。相同名称可能对应不同代币，请核对完整地址。存证仅验证快照完整性。
        </p>
        <a
          href="https://pump.fun/coin/9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump"
          target="_blank"
          rel="noreferrer"
        >
          Pump.fun · Fartcoin ↗
        </a>
        <p>快照摘要</p>
        <code>{digest}</code>
        <p>{problem || (!receipt ? '正在验证签名…' : 'ML-DSA-65 签名及公钥指纹已在本机核对')}</p>
        {receipt && (
          <div className="guide-actions">
            <button className="black" onClick={() => verify(receipt)}>
              查看原件与主网复验
            </button>
            <button onClick={() => download(receipt)}>下载 JSON ↓</button>
          </div>
        )}
        {tx ? (
          <div>
            <p>已确认 · 区块 #{tx.block}</p>
            <a href={'https://www.oklink.com/x-layer/tx/' + tx.txid} target="_blank" rel="noreferrer">
              查看交易 ↗
            </a>
            <code>{tx.txid}</code>
            <p>合约地址</p>
            <code>{tx.addr}</code>
          </div>
        ) : receipt && data && !error ? (
          <>
            <p>尚未登记主网回执。评委可直接复验，无需重复部署。</p>
            <details open={location.hash === '#mainnet'}>
              <summary>部署或找回主网回执</summary>
              <Anchor receipt={receipt} pin={() => {}} onConfirmed={refresh} />
              <Recover refresh={refresh} />
            </details>
          </>
        ) : null}
      </article>
    </div>
  )
}
function Recover({ refresh }) {
  const [message, say] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const txid = e.currentTarget.elements.hash.value.trim()
        if (!/^0x[\da-f]{64}$/i.test(txid)) return say('请填写有效的交易哈希')
        say('核对中…')
        try {
          const r = await fetch('/mainnet.json').then((r) => r.json())
          const { publicKey, signature } = r
          const a = await fetch('/api/anchor', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ digest, publicKey, signature, txid }),
          }).then((r) => r.json())
          if (a.addr) await refresh()
          say(a.pending ? '待确认，请稍后复查' : a.error || '已核对')
        } catch {
          say('核对失败，请稍后重试')
        }
      }}
    >
      <input name="hash" placeholder="已有部署交易？粘贴交易哈希" aria-label="部署交易哈希" />
      <button className="black">核对</button>
      <span role="status">{message}</span>
    </form>
  )
}
