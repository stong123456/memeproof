import React, { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesColumn,
  CheckCircle2,
  FileCheck2,
  LoaderCircle,
  ScanLine,
  ShieldCheck,
  Boxes,
  Activity,
  Flame,
  ChartColumnBig,
} from 'lucide-react'
import { checkFingerprint, inspectReceipt, proofFields } from './receipt.js'
import { specimens, issuer, verifiedBlock } from './specimens.js'
import { boards } from './screens.js'
import { ShareProof } from './PublicProof.jsx'

async function signedSample(item) {
  const response = await fetch('/' + item.file + '.json', { signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw Error()
  const receipt = await response.json()
  const { fingerprint, snapshot } = inspectReceipt(receipt)
  checkFingerprint(fingerprint, issuer)
  if (receipt.digest !== item.digest || snapshot.kind !== item.kind) throw Error()
  return receipt
}

function CheckSample({ item, verify }) {
  const [result, setResult] = useState(null)
  const [busy, spin] = useState(false)
  async function run() {
    setResult(null)
    spin(true)
    try {
      const receipt = await signedSample(item)
      const response = await fetch('/api/recheck', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...proofFields(receipt), txid: item.txid }),
        signal: AbortSignal.timeout(40000),
      })
      if (!response.ok) throw Error()
      const height = verifiedBlock(await response.json(), item)
      setResult({ height, receipt })
    } catch {
      setResult({ error: true })
    } finally {
      spin(false)
    }
  }
  return (
    <>
      <button className="demo-check black" onClick={run} disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={18} /> : <ScanLine size={18} />}
        {busy ? '复验中…' : result?.height ? '重新复验' : '主网复验'}
      </button>
      {result && (
        <div className="demo-result" role="status">
          {result.error ? (
            <span>未能确认存证，请检查网络后重试。</span>
          ) : (
            <>
              <strong>
                <CheckCircle2 size={17} />
                签名与合约匹配 · 复验区块 #{result.height}
              </strong>
              <button onClick={() => verify(result.receipt)}>查看原件</button>
              <a href={'https://www.oklink.com/x-layer/tx/' + item.txid} target="_blank" rel="noreferrer">
                部署交易 <ArrowUpRight size={15} />
              </a>
              <ShareProof txid={item.txid} />
            </>
          )}
        </div>
      )}
    </>
  )
}

export function Demo({ verify, nav }) {
  const [selected, pick] = useState(specimens[0])
  return (
    <div className="proof-demo">
      <div className="demo-brand">
        <div className="demo-mark">
          <ShieldCheck size={30} strokeWidth={2.3} />
        </div>
        <div>
          <h2>X Layer 抗量子存证</h2>
          <small>ML-DSA-65 签名 · 免钱包 · 零 Gas 复验</small>
        </div>
      </div>
      <div className="demo-picks" role="group" aria-label="选择主网凭证">
        {specimens.map((item) => (
          <button key={item.digest} aria-pressed={item === selected} onClick={() => pick(item)}>
            <i />
            {item.symbol}
          </button>
        ))}
      </div>
      <CheckSample key={selected.digest} item={selected} verify={verify} />
      <button className="demo-library" onClick={() => nav('存证库')}>
        存证库 <ArrowRight size={16} />
      </button>
    </div>
  )
}

const format = (n) => (n != null && Number.isFinite(Number(n)) ? Number(n).toLocaleString('zh-CN') : '—')
export function Coverage({ db, errors, get, nav }) {
  const [chain, update] = useState(null)
  const [offline, fail] = useState(false)
  useEffect(() => {
    let active = true
    const fetchData = () =>
      get('radar')
        .then((v) => {
          if (active) {
            update(v)
            fail(false)
          }
        })
        .catch(() => {
          if (active) fail(true)
        })
    fetchData()
    const timer = setInterval(fetchData, 60000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [get])
  const claims = db.claims
  const seen = claims?.checked ? claims.feed : null
  const count = seen?.reduce((sum, p) => sum + p.claims.length, 0)
  const processed = chain && chain.total - chain.pending
  const creators = seen && new Set(seen.map((p) => p.creator).filter(Boolean)).size
  const activity = chain
    ? [
        [chain.projects, '链上登记项目'],
        [processed, '已处理事件'],
      ]
    : [
        [creators, '创建钱包'],
        [specimens.length, '主网案例'],
      ]
  const hasRate =
    processed > 0 &&
    chain?.matched != null &&
    Number(chain.matched) >= 0 &&
    Number(chain.matched) <= processed
  const rate = hasRate ? ((chain.matched / processed) * 100).toFixed(1) + '%' : '—'
  return (
    <div className="coverage-side">
      <div className="toolbar">
        <ChartNoAxesColumn size={25} strokeWidth={2.5} />
        <h2>数据覆盖率</h2>
        <button onClick={() => nav('数据覆盖率')}>
          详情 <ArrowRight size={16} />
        </button>
      </div>
      <div className="coverage-card">
        <div className="coverage-cells">
          {[[seen?.length, '收录项目'], [count, '承诺条目'], ...activity].map(([value, label]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{format(value)}</b>
            </div>
          ))}
        </div>
        <div className="coverage-rate">
          <span>机制核验通过率</span>
          <b>{rate}</b>
        </div>
        {hasRate && <progress aria-label="机制核验通过率" value={chain.matched} max={processed} />}
        <p>
          {offline
            ? chain
              ? '链上索引延迟，显示上次记录。'
              : '链上索引暂不可用，缺失数据以 — 表示。'
            : '通过率仅统计已处理的 X Layer 事件。'}
          {errors.claims || claims?.error ? '承诺采集延迟。' : ''}
        </p>
      </div>
      <div className="network">
        <Boxes size={20} />
        <b>X Layer 主网</b>
        {db.block ? (
          <a
            href={'https://www.oklink.com/x-layer/block/' + db.block.height}
            target="_blank"
            rel="noreferrer"
          >
            {errors.block ? '上次 ' : ''}#{db.block.height}
            <ArrowUpRight size={15} />
          </a>
        ) : (
          <small>{errors.block ? '暂不可用' : '同步中…'}</small>
        )}
      </div>
    </div>
  )
}

export function BoardMenu({ nav, active }) {
  const icons = { activity: Activity, buybacks: Flame, heat: ChartColumnBig }
  return (
    <div className="rank-tabs" role="group" aria-label="榜单类型">
      {Object.entries(boards).map(([id, label]) => {
        const Icon = icons[id]
        return (
          <button key={id} aria-pressed={id === active} onClick={() => nav('榜单', id)}>
            <Icon size={19} />
            {label}榜{!active && <ArrowUpRight size={16} />}
          </button>
        )
      })}
    </div>
  )
}

export function VerifyButton({ verify }) {
  return (
    <button className="verify-file" onClick={() => verify(true)}>
      <FileCheck2 size={16} />
      验证凭证
    </button>
  )
}
