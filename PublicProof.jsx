import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Link2, LoaderCircle, Search } from 'lucide-react'
import { isTxHash } from './wallet.js'
import { inspectPublic, matchesOriginal } from './public-proof.js'

export function ShareProof({ txid }) {
  const [text, change] = useState('复制公开核验链接')
  if (!isTxHash(txid)) return null
  const url = new URL('/?tx=' + txid + '#verify', location.origin).href
  return (
    <button
      className="share-proof"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          change('已复制核验链接')
        } catch {
          window.prompt('复制公开核验链接', url)
        }
      }}
    >
      <Link2 size={16} />
      {text}
    </button>
  )
}

export function PublicProof({ receipt, record, setRecord }) {
  const [tx, change] = useState(() => new URLSearchParams(location.search).get('tx') || '')
  const [busy, spin] = useState(false)
  const [error, fail] = useState('')
  const serial = useRef(0)
  const pin = import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT
  async function search(e) {
    e?.preventDefault()
    const current = ++serial.current
    spin(true)
    fail('')
    setRecord(null)
    try {
      if (!isTxHash(tx)) throw Error('请填写以 0x 开头的 64 位交易哈希')
      const response = await fetch('/api/transaction?q=' + tx, {
        signal: AbortSignal.timeout(40000),
        redirect: 'error',
      })
      if (!response.ok)
        throw Error(
          response.status === 429
            ? '请求频繁，请稍后重试'
            : '未能核对存证。请确认交易已在 X Layer 主网成功部署，稍后重试。',
        )
      const result = inspectPublic(await response.json(), tx)
      if (current === serial.current) setRecord(result)
    } catch (err) {
      if (current === serial.current) fail(err.message)
    } finally {
      if (current === serial.current) spin(false)
    }
  }
  useEffect(() => {
    if (tx) search()
    return () => {
      serial.current++
    }
  }, [])
  return (
    <div className="chain-check public-proof">
      <b>凭交易哈希查存证</b>
      <form onSubmit={search}>
        <input
          aria-label="公开存证交易哈希"
          value={tx}
          maxLength={66}
          disabled={busy}
          placeholder="0x… X Layer 部署交易哈希"
          onChange={(e) => {
            change(e.target.value.trim())
            setRecord(null)
            fail('')
          }}
        />
        <button className="black" disabled={!tx || busy}>
          {busy ? <LoaderCircle className="spin" size={16} /> : <Search size={16} />}核对存证
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {record && (
        <div className="verified" role="status">
          <b>
            <CheckCircle2 size={17} />
            合约与 ML-DSA-65 签名已核对
          </b>
          <a
            target="_blank"
            rel="noreferrer"
            href={'https://www.oklink.com/x-layer/tx/' + record.anchor.txid}
          >
            X Layer · 部署区块 #{record.anchor.block} ↗
          </a>
          <code>{record.anchor.addr}</code>
          <p>内容摘要 · SHA-256</p>
          <code>{record.proof.digest}</code>
          <p>签名公钥指纹 · SHA-256</p>
          <code>{record.fingerprint}</code>
          <p>
            {pin?.toLowerCase() === record.fingerprint
              ? '公钥符合本站预设指纹。'
              : '请独立核对公钥指纹，签名者身份未确认。'}
          </p>
          {receipt ? (
            matchesOriginal(record, receipt) ? (
              <b>原件与链上摘要、公钥和签名一致</b>
            ) : (
              <p role="alert">当前文件与这笔存证不匹配</p>
            )
          ) : (
            <p>未提供原件。导入下方 JSON 凭证可核对内容，链上无法还原原文。</p>
          )}
          <ShareProof txid={record.anchor.txid} />
        </div>
      )}
    </div>
  )
}
