import { issuer } from './specimens.js'
import { L } from './locale.js'
import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Link2, LoaderCircle, Search } from 'lucide-react'
import { isTxHash } from './wallet.js'
import { inspectPublic, matchesOriginal } from './public-proof.js'

export function ShareProof({ txid }) {
  const [text, change] = useState(L('复制公开核验链接', 'Copy public link'))
  if (!isTxHash(txid)) return null
  const url = new URL('/?tx=' + txid + '#verify', location.origin).href
  return (
    <button
      className="share-proof"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          change(L('已复制核验链接', 'Link copied'))
        } catch {
          window.prompt(L('复制公开核验链接', 'Copy public link'), url)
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
  const pin =
    import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT ||
    (location.hostname === 'memeproof.fun' ? issuer : '')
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
            ? L('请求频繁，请稍后重试', 'Too many requests. Retry later.')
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
      <b>{L('凭交易哈希查存证', 'Find by transaction')}</b>
      <form onSubmit={search}>
        <input
          aria-label={L('公开存证交易哈希', 'Transaction hash')}
          value={tx}
          maxLength={66}
          disabled={busy}
          placeholder={L('0x… X Layer 部署交易哈希', '0x… X Layer deployment')}
          onChange={(e) => {
            change(e.target.value.trim())
            setRecord(null)
            fail('')
          }}
        />
        <button className="black" disabled={!tx || busy}>
          {busy ? <LoaderCircle className="spin" size={16} /> : <Search size={16} />}
          {L('核对存证', 'Verify')}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {record && (
        <div className="verified" role="status">
          <b>
            <CheckCircle2 size={17} />
            {L('合约与 ML-DSA-65 签名已核对', 'Contract and ML-DSA-65 verified')}
          </b>
          <a
            target="_blank"
            rel="noreferrer"
            href={'https://www.oklink.com/x-layer/tx/' + record.anchor.txid}
          >
            {L('X Layer · 部署区块 #', 'X Layer · Deployment block #')}
            {record.anchor.block} ↗
          </a>
          <code>{record.anchor.addr}</code>
          <p>{L('内容摘要 · SHA-256', 'Content digest · SHA-256')}</p>
          <code>{record.proof.digest}</code>
          <p>{L('签名公钥指纹 · SHA-256', 'Key fingerprint · SHA-256')}</p>
          <code>{record.fingerprint}</code>
          <p>
            {pin?.toLowerCase() === record.fingerprint
              ? L('公钥符合本站预设指纹。', 'Matches the pinned key.')
              : L(
                  '请独立核对公钥指纹，签名者身份未确认。',
                  'Check the fingerprint independently. Signer not identified.',
                )}
          </p>
          {receipt ? (
            matchesOriginal(record, receipt) ? (
              <b>{L('原件与链上摘要、公钥和签名一致', 'Original matches the digest, key and signature')}</b>
            ) : (
              <p role="alert">{L('当前文件与这笔存证不匹配', 'File does not match')}</p>
            )
          ) : (
            <p>
              {L(
                '未提供原件。导入下方 JSON 凭证可核对内容，链上无法还原原文。',
                'Import the original JSON below. The deployment cannot restore its contents.',
              )}
            </p>
          )}
          <ShareProof txid={record.anchor.txid} />
        </div>
      )}
    </div>
  )
}
