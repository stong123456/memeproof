import { L } from './locale.js'
import { verifiedBlock } from './specimens.js'
import { pin as trusted } from './client-pin.js'
import { PublicProof, ShareProof } from './PublicProof.jsx'
import { decisions } from './passport.js'
import React, { useRef, useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Download,
  FileUp,
  ShieldCheck,
  X,
  LoaderCircle,
} from 'lucide-react'
import { inspectReceipt, proofFields, maxBytes } from './receipt.js'

export function download(receipt) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }))
  a.download = 'MemeProof-' + receipt.digest.slice(2, 14) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

const sol = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const blockLink = (n) => 'https://www.oklink.com/x-layer/block/' + n

function Result({ file, receipt, snapshot, fingerprint }) {
  const [tx, setTx] = useState('')
  const [result, setResult] = useState(null)
  const [busy, spin] = useState(false)
  const [error, fail] = useState('')
  const outcome = useRef(null)
  React.useEffect(() => {
    if (error || result) outcome.current?.scrollIntoView({ block: 'nearest' })
  }, [result, error])
  const [expanded, expand] = useState(false)
  const mint = typeof snapshot.mint === 'string' && sol.test(snapshot.mint) && snapshot.mint
  const claims = Array.isArray(snapshot.claims) ? snapshot.claims.slice(0, 15) : []
  async function recheck(e) {
    e.preventDefault()
    spin(true)
    fail('')
    setResult(null)
    try {
      const body = proofFields(receipt)
      if (tx.trim()) body.txid = tx.trim()
      const response = await fetch('/api/recheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(40000),
      })
      const data = await response.json()
      if (!response.ok) throw Error(data.error || '节点暂不可用')
      verifiedBlock(data, body.txid ? { txid: body.txid } : null)
      setResult(data)
    } catch (err) {
      fail(err.message)
    } finally {
      spin(false)
    }
  }
  return (
    <>
      <div className="verified">
        <b>
          <CheckCircle2 size={19} />
          {L('本地验签通过', 'Verified locally')}
        </b>
        <p>
          {file}
          {L(' · SHA-256 摘要与 ML-DSA-65 签名一致', ' · SHA-256 and ML-DSA-65 match')}
        </p>
        <button onClick={() => download(receipt)}>
          <Download size={16} />
          {L('下载凭证', 'Download proof')}
        </button>
      </div>
      <p>
        {!trusted
          ? L('未预设签名公钥，请通过独立渠道核对指纹。', 'No pinned key. Check the signer independently.')
          : trusted.toLowerCase() === fingerprint
            ? L('公钥符合本站预设指纹。', 'Matches the pinned key.')
            : L('公钥与本站预设指纹不一致，签名者未确认。', 'Different key. Signer not confirmed.')}
      </p>
      <h3>{L('签名覆盖的内容', 'Signed content')}</h3>
      {mint && (
        <a href={'https://pump.fun/coin/' + mint} target="_blank" rel="noreferrer">
          {mint}
          <ArrowUpRight size={16} />
        </a>
      )}
      {Number.isSafeInteger(snapshot.checked) && (
        <p>
          {L('记录时间（签名者提供） · ', 'Signer timestamp · ')}
          {new Date(snapshot.checked).toLocaleString('zh-CN')}
        </p>
      )}
      {snapshot.section === 'profile-version' && typeof snapshot.description === 'string' && (
        <div className="finding">
          <b>
            {L('简介版本', 'Profile version')} {String(snapshot.version)}
          </b>
          <blockquote>{snapshot.description || L('空简介', 'Empty profile')}</blockquote>
          {typeof snapshot.previous === 'string' && (
            <p>
              {L('前一版摘要', 'Previous digest')} <code>{snapshot.previous}</code>
            </p>
          )}
        </div>
      )}
      {['league-pick', 'league-result'].includes(snapshot.kind) && typeof snapshot.choice === 'boolean' && (
        <div className="finding">
          <b>
            {L('联合曲线 1 小时挑战 · ', '1h curve challenge · ')}
            {snapshot.choice ? L('能完成', 'Yes') : L('不能完成', 'No')}
          </b>
          <p>
            {L('截止 ', 'Deadline ')}
            {new Date(snapshot.deadline).toLocaleString('zh-CN')}
          </p>
          {snapshot.kind === 'league-result' && (
            <>
              <b>结算 · {Object.hasOwn(decisions, snapshot.status) ? decisions[snapshot.status] : '未知'}</b>
              <p>对应判断的 SHA-256 摘要</p>
              <code>{String(snapshot.prediction)}</code>
            </>
          )}
          {[snapshot.start, snapshot.sample].map(
            (s, i) =>
              Number.isSafeInteger(s?.slot) && (
                <p key={i}>
                  {i ? '结算' : L('提交', 'Submit')}采样 ·{' '}
                  {s.complete === true ? L('已完成', 'Complete') : s.complete === false ? '未完成' : '未确认'}{' '}
                  · {new Date(s.time).toLocaleString('zh-CN')}
                  <a href={'https://solscan.io/block/' + s.slot} target="_blank" rel="noreferrer">
                    Solana Slot {s.slot} ↗
                  </a>
                </p>
              ),
          )}
        </div>
      )}
      {claims.map(
        (c, i) =>
          typeof c?.quote === 'string' && (
            <blockquote key={i}>
              {c.quote}
              <p>
                {String(c.kind ?? '')} · {String(c.status ?? '待核实')}
              </p>
            </blockquote>
          ),
      )}
      {Array.isArray(snapshot.history) && snapshot.history.length > 0 && (
        <details>
          <summary>历史声明 · {snapshot.history.length} 个版本</summary>
          {snapshot.history.slice(0, 9).map(
            (h, i) =>
              typeof h?.text === 'string' && (
                <blockquote key={i}>
                  {h.text}
                  <p>{Number.isSafeInteger(h.seen) && new Date(h.seen).toLocaleString('zh-CN')}</p>
                </blockquote>
              ),
          )}
        </details>
      )}
      <details onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>{L('查看摘要、公钥指纹与完整快照', 'Digest, key and snapshot')}</summary>
        <p>{L('内容摘要 · SHA-256', 'Content digest · SHA-256')}</p>
        <code>{receipt.digest}</code>
        <p>{L('公钥指纹 · SHA-256', 'Key fingerprint · SHA-256')}</p>
        <code>{fingerprint}</code>
        <pre>{expanded && receipt.payload}</pre>
      </details>
      <p>
        {L(
          '仅证明内容与文件内公钥的签名一致。签名者身份、声明真实性和履约状态需另行核实。',
          'Check signer identity and delivery separately. A signature alone cannot establish truth.',
        )}
      </p>
      <div className="chain-check">
        <b>{L('X Layer 主网复验', 'X Layer verification')}</b>
        <p>
          {L(
            '仅发送公钥、签名、摘要及可选交易哈希。只读查询，无需钱包或 Gas。',
            'Only the public key, signature, digest and optional transaction hash are sent. No wallet or gas.',
          )}
        </p>
        <form onSubmit={recheck}>
          <input
            aria-label={L('部署交易哈希', 'Deployment hash')}
            placeholder={L('可选 · 输入 0x 部署交易哈希核对永久存证', 'Optional deployment hash')}
            pattern="0x[a-fA-F0-9]{64}"
            maxLength={66}
            value={tx}
            disabled={busy}
            onChange={(e) => {
              setTx(e.target.value.trim())
              setResult(null)
              fail('')
            }}
          />
          <button className="black" disabled={busy}>
            {busy ? <LoaderCircle className="spin" /> : <ShieldCheck size={18} />}
            {busy
              ? L('主网复验中…', 'Checking…')
              : tx
                ? L('复验签名并核对存证', 'Check proof & deployment')
                : L('在 X Layer 主网复验', 'Check on X Layer')}
          </button>
        </form>
        <div ref={outcome}>
          {error && (
            <p role="alert">
              {L('主网核对未完成 · ', 'Not verified · ')}
              {error}
            </p>
          )}
          {result && (
            <div className="verified" role="status">
              <b>
                <CheckCircle2 size={18} />
                {L('主网只读验签通过', 'Mainnet signature verified')}
              </b>
              <a href={blockLink(result.height)} target="_blank" rel="noreferrer">
                X Layer · #{result.height}
                <ArrowUpRight size={16} />
              </a>
              {result.anchor?.addr && <ShareProof txid={result.anchor.txid} />}
              {result.anchor?.addr ? (
                <a
                  href={'https://www.oklink.com/x-layer/tx/' + result.anchor.txid}
                  target="_blank"
                  rel="noreferrer"
                >
                  {L('存证合约已匹配 · ', 'Deployment confirmed · ')}
                  {result.anchor.addr}
                  <ArrowUpRight size={16} />
                </a>
              ) : (
                <p>
                  {result.anchor?.pending
                    ? L('未找到部署回执，请稍后复查。', 'Receipt unavailable. Retry later.')
                    : L('未提供交易哈希，未核对永久存证。', 'No transaction hash. Deployment not checked.')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

export default function Verifier({ initial, close }) {
  const dialog = useRef(null)
  const input = useRef(null)
  const [record, setRecord] = useState(null)
  const [data, show] = useState(null)
  const [error, fail] = useState('')
  const [loading, spin] = useState(false)
  const serial = useRef(0)
  async function inspect(file) {
    const token = ++serial.current
    show(null)
    fail('')
    spin(true)
    try {
      if (file?.size > maxBytes) throw Error('文件过大，最大支持 2 MiB')
      const receipt = file
        ? JSON.parse(await file.text())
        : initial || (await fetch('/example.json').then((r) => r.json()))
      const result = inspectReceipt(receipt)
      const label =
        new Map([
          ['native', 'X Layer 原生代币'],
          ['dna', 'Developer DNA'],
          ['alerts', 'Promise Alert'],
          ['passport', 'Proof Passport'],
          ['statement', '声明与近期版本'],
          ['league-pick', 'MemeLeague 判断'],
          ['league-result', 'MemeLeague 结算'],
        ]).get(result.snapshot.kind) || '项目快照'
      if (token === serial.current)
        show({ receipt, ...result, file: file?.name || (initial ? label : '示例 · 代币 $TESTNET 历史快照') })
    } catch (err) {
      if (token === serial.current) fail(err instanceof SyntaxError ? '无法解析 JSON 凭证' : err.message)
    } finally {
      if (token === serial.current) spin(false)
    }
  }
  const inspectInitial = React.useEffectEvent(() => inspect())
  React.useEffect(() => {
    const el = dialog.current
    el.showModal()
    if (initial) inspectInitial()
    return () => el.close()
  }, [initial])
  return (
    <dialog
      className="verifier"
      ref={dialog}
      aria-labelledby="v-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <div className="row">
          <ShieldCheck size={28} />
          <h2 id="v-title">{L('验证凭证', 'Verify')}</h2>
          <button aria-label={L('关闭验证', 'Close')} onClick={close}>
            <X />
          </button>
        </div>
        {!initial && <PublicProof receipt={data?.receipt} record={record} setRecord={setRecord} />}
        <p>
          {L(
            '凭证内容仅在本机解析。文件自带的区块信息不作为验证依据。',
            'Files are parsed locally. Embedded block numbers are not trusted.',
          )}
        </p>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            if (e.target.files[0]) inspect(e.target.files[0])
            e.target.value = ''
          }}
        />
        <button
          className="upload"
          onClick={() => input.current.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.files[0]) inspect(e.dataTransfer.files[0])
          }}
        >
          <FileUp size={22} />
          {loading
            ? L('正在读取…', 'Reading…')
            : L('选择或拖入 JSON 凭证', 'Choose or drop a JSON file')}{' '}
          <span>≤ 2 MiB</span>
        </button>
        {!initial && (
          <button className="sample" onClick={() => inspect()}>
            {L('试用真实样例 · $TESTNET ', 'Open sample · $TESTNET ')}
            <ArrowUpRight size={15} />
          </button>
        )}
        {error && (
          <p role="alert">
            <CircleAlert size={16} />
            {L(' 验证失败 · ', ' Verification failed · ')}
            {error}
          </p>
        )}
        {data && <Result key={serial.current} {...data} />}
      </div>
    </dialog>
  )
}
