import { NativeInfo } from './Intel.jsx'
import React, { useEffect, useState } from 'react'
import { BarChart3, ShieldCheck } from 'lucide-react'
import { Anchor } from './Background.jsx'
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
export function Stats({ verify }) {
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
    if (['#stats', '#mainnet', '#cat', '#fartcoin'].includes(location.hash))
      document.querySelector(location.hash)?.scrollIntoView()
    return () => clearInterval(timer)
  }, [])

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
      <div id="mainnet">
        <div className="row title">
          <h2>
            <ShieldCheck />
            双生态主网存证
          </h2>
        </div>
        <p>两份独立快照，均在 X Layer 主网复验。签名只证明记录完整性。只有核对到部署交易后才显示已确认。</p>
        <div className="specimens">
          <Specimen
            name="cat"
            path="/quantum-cat.json"
            digest="0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a"
            tx={data?.cat}
            {...{ data, error, refresh, verify }}
          />
          <Specimen
            name="fartcoin"
            path="/mainnet.json"
            digest={fartDigest}
            tx={data?.example}
            {...{ data, error, refresh, verify }}
          />
        </div>
      </div>
    </div>
  )
}
function Specimen({ name, path, digest, tx, data, error, refresh, verify }) {
  const [receipt, save] = useState(null),
    [problem, warn] = useState(''),
    [network, show] = useState('')
  useEffect(() => {
    fetch(path)
      .then((r) => r.json())
      .then((file) => {
        const { fingerprint } = inspectReceipt(file)
        checkFingerprint(fingerprint, '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9')
        if (file.digest !== digest) throw Error()
        save(file)
      })
      .catch(() => warn('原件未能通过校验，请重新加载。'))
  }, [digest, path])
  const cat = name === 'cat'
  const s = receipt && JSON.parse(receipt.payload)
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
      if (!r.ok || a.chain !== 196 || !a.height || (tx && a.anchor?.addr !== tx.addr)) throw Error()
      show('主网验签通过 · 区块 #' + a.height + (tx ? ' · 合约已匹配' : ' · 未核对部署'))
    } catch {
      show('复验未通过或节点暂不可用，请重试')
    }
  }
  return (
    <article id={name}>
      <small>{cat ? '01  /  X LAYER · 原生资产' : '02  /  PUMP.FUN · 跨链履历'}</small>
      <h3>{cat ? '量子猫' : 'Fartcoin'}</h3>
      <p>
        {cat
          ? '核查合约代码、初始铸币和 WOKB 池余额。交易发起人不一定是当前控制人。'
          : '核对同一创建钱包的 30 个项目。同名代币可能对应不同地址，请以完整地址为准。'}
      </p>
      <a
        href={
          cat
            ? 'https://web3.okx.com/zh-hans/token/x-layer/0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb'
            : 'https://pump.fun/coin/9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump'
        }
        target="_blank"
        rel="noreferrer"
      >
        {cat ? 'OKX Wallet' : 'Pump.fun'} · 查看行情 ↗
      </a>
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
      {receipt && (
        <>
          <button className="check-chain" disabled={network === '复验中…'} onClick={recheck}>
            X Layer 只读复验 ↗
          </button>
          <p role="status">{network}</p>
        </>
      )}
      <p>快照摘要</p>
      <code>{digest}</code>
      <p>{problem || (!receipt ? '正在验证签名…' : 'ML-DSA-65 签名及公钥指纹已在本机核对')}</p>
      {receipt && (
        <div className="guide-actions">
          <button className="black" onClick={() => verify(receipt)}>
            查看原件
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
          <details open={location.hash === '#' + name}>
            <summary>部署或找回主网回执</summary>
            <Anchor receipt={receipt} pin={() => {}} onConfirmed={refresh} />
            <Recover refresh={refresh} receipt={receipt} />
          </details>
        </>
      ) : null}
    </article>
  )
}
function Recover({ refresh, receipt }) {
  const [message, say] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const txid = e.currentTarget.elements.hash.value.trim()
        if (!/^0x[\da-f]{64}$/i.test(txid)) return say('请填写有效的交易哈希')
        say('核对中…')
        try {
          const { publicKey, signature, digest } = receipt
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
