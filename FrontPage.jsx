import { tr } from './locale.js'
import { L } from './locale.js'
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
        {busy
          ? L('复验中…', 'Verifying…')
          : result?.height
            ? L('重新复验', 'Recheck')
            : L('主网复验', 'Verify on mainnet')}
      </button>
      {result && (
        <div className="demo-result" role="status">
          {result.error ? (
            <span>
              {L('未能确认存证，请检查网络后重试。', 'Could not verify. Check your network and retry.')}
            </span>
          ) : (
            <>
              <strong>
                <CheckCircle2 size={17} />
                {L('签名与合约匹配 · 复验区块 #', 'Signature and contract match · block #')}
                {result.height}
              </strong>
              <button onClick={() => verify(result.receipt)}>{L('查看原件', 'Open original')}</button>
              <a href={'https://www.oklink.com/x-layer/tx/' + item.txid} target="_blank" rel="noreferrer">
                {L('部署交易 ', 'Deployment ')}
                <ArrowUpRight size={15} />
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
          <h2>{L('X Layer 抗量子存证', 'X Layer proofs')}</h2>
          <small>{L('ML-DSA-65 签名 · 免钱包 · 零 Gas 复验', 'ML-DSA-65 · No wallet or gas needed')}</small>
        </div>
      </div>
      <div className="demo-picks" role="group" aria-label={L('选择主网凭证', 'Select a proof')}>
        {specimens.map((item) => (
          <button key={item.digest} aria-pressed={item === selected} onClick={() => pick(item)}>
            <i />
            {item.symbol}
          </button>
        ))}
      </div>
      <CheckSample key={selected.digest} item={selected} verify={verify} />
      <button className="demo-library" onClick={() => nav('存证库')}>
        {L('存证库 ', 'Proofs ')}
        <ArrowRight size={16} />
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
        <h2>{L('数据覆盖率', 'Coverage')}</h2>
        <button onClick={() => nav('数据覆盖率')}>
          {L('详情 ', 'Details ')}
          <ArrowRight size={16} />
        </button>
      </div>
      <div className="coverage-card">
        <div className="coverage-cells">
          {[[seen?.length, '收录项目'], [count, '承诺条目'], ...activity].map(([value, label]) => (
            <div key={tr(label)}>
              <small>{tr(label)}</small>
              <b>{format(value)}</b>
            </div>
          ))}
        </div>
        <div className="coverage-rate">
          <span>{L('机制核验通过率', 'Mechanism match rate')}</span>
          <b>{rate}</b>
        </div>
        {hasRate && (
          <progress
            aria-label={L('机制核验通过率', 'Mechanism match rate')}
            value={chain.matched}
            max={processed}
          />
        )}
        <p>
          {offline
            ? chain
              ? L('链上索引延迟，显示上次记录。', 'Index delayed. Showing prior data.')
              : L('链上索引暂不可用，缺失数据以 — 表示。', 'Index unavailable. Missing values show as —.')
            : L('通过率仅统计已处理的 X Layer 事件。', 'Based on processed X Layer events only.')}
          {errors.claims || claims?.error ? L('承诺采集延迟。', 'Claim feed delayed.') : ''}
        </p>
      </div>
      <div className="network">
        <Boxes size={20} />
        <b>{L('X Layer 主网', 'X Layer Mainnet')}</b>
        {db.block ? (
          <a
            href={'https://www.oklink.com/x-layer/block/' + db.block.height}
            target="_blank"
            rel="noreferrer"
          >
            {errors.block ? L('上次 ', 'Last ') : ''}#{db.block.height}
            <ArrowUpRight size={15} />
          </a>
        ) : (
          <small>{errors.block ? L('暂不可用', 'Unavailable') : L('同步中…', 'Syncing…')}</small>
        )}
      </div>
    </div>
  )
}

export function BoardMenu({ nav, active }) {
  const icons = { activity: Activity, buybacks: Flame, heat: ChartColumnBig }
  return (
    <div className="rank-tabs" role="group" aria-label={L('榜单类型', 'Ranking type')}>
      {Object.entries(boards).map(([id, label]) => {
        const Icon = icons[id]
        return (
          <button key={id} aria-pressed={id === active} onClick={() => nav('榜单', id)}>
            <Icon size={19} />
            {tr(label)}
            {L('榜', '')}
            {!active && <ArrowUpRight size={16} />}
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
      {L('验证凭证', 'Verify')}
    </button>
  )
}
