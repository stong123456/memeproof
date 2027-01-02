import { pin as trusted } from './client-pin.js'
import { inspectReceipt, checkFingerprint } from './receipt.js'
import { safeLink } from './links.js'
import { download } from './Verifier.jsx'
import { Anchor } from './Background.jsx'
import React, { useState, useEffect } from 'react'
const when = (t) => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '时间未确认')
const link = (url, text) =>
  safeLink(url, ['x.com', 'solscan.io']) && (
    <a href={url} target="_blank" rel="noreferrer">
      {text} ↗
    </a>
  )
const sol = (path, text) => link('https://solscan.io/' + path, text)
function format(n, d) {
  if (n == null) return '未知'
  if (d == null) return n + ' 原始单位'
  const x = BigInt(n),
    z = (x < 0n ? -x : x).toString().padStart(d + 1, '0')
  const part = d ? z.slice(-d).replace(/0+$/, '') : ''
  return (x < 0n ? '−' : '') + BigInt(d ? z.slice(0, -d) : z).toLocaleString('en') + (part ? '.' + part : '')
}
export default function Evidence({ id, archive, verify }) {
  const [pinned, pin] = useState(false)
  const [sig, change] = useState('')
  const [tick, refresh] = useState(0)
  useEffect(() => {
    const t = setInterval(() => {
      if (!pinned && !archive && !document.hidden && !sig) refresh((n) => n + 1)
    }, 90000)
    return () => clearInterval(t)
  }, [sig, pinned, archive])
  const [r, set] = useState(null),
    [input, type] = useState('')
  useEffect(() => {
    let ok = true
    if (!tick) set(null)
    const controller = new AbortController()
    fetch(
      archive
        ? '/api/archive?q=' + archive
        : '/api/report?q=' + encodeURIComponent(id + (sig ? ':' + sig : '')),
      { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]) },
    )
      .then(async (response) => {
        if (!ok) return
        if (!response.ok) throw Error('未能获取报告，数据源可能暂时不可用。')
        const receipt = await response.json()
        const { snapshot, fingerprint } = inspectReceipt(receipt)
        checkFingerprint(fingerprint, trusted)
        if (
          snapshot.mint !== id ||
          (archive && receipt.digest !== archive) ||
          (!archive && (snapshot.requestedSignature || '') !== sig) ||
          !Array.isArray(snapshot.social?.posts) ||
          !Array.isArray(snapshot.wallet?.txs) ||
          snapshot.wallet.creator !== snapshot.creator
        )
          throw Error('报告与当前项目或交易不匹配')
        if (ok) set(receipt)
      })
      .catch(() => {
        if (ok) set({ error: '未能取得与本项目匹配且签名有效的报告，请检查地址、网络及签名指纹。' })
      })
    return () => {
      ok = false
      controller.abort()
    }
  }, [id, sig, tick, archive])
  if (!r) return <p>正在读取 X 原帖、Solana 交易和 X Layer 验签结果…</p>
  const form = (
    <form
      className="txform"
      onSubmit={(e) => {
        e.preventDefault()
        refresh(0)
        change(input.trim())
      }}
    >
      <input
        required
        pattern="[1-9A-HJ-NP-Za-km-z]{64,88}"
        placeholder="Solana 交易签名"
        value={input}
        onChange={(e) => type(e.target.value)}
      />
      <button className="black">查交易</button>
    </form>
  )
  if (r.error)
    return (
      <p>
        {r.error}
        {sig && (
          <button
            onClick={() => {
              refresh(0)
              change('')
            }}
          >
            返回钱包
          </button>
        )}
      </p>
    )
  const { social: s, wallet: w, checked } = JSON.parse(r.payload)
  const amount = (n) => format(n, w.decimals)
  const locked = w.locks?.items.filter((a) => a.confirmed && a.fromCreator) || []
  const total = locked.reduce((n, a) => n + BigInt(a.deposit), 0n)
  const burns = w.txs.flatMap((x) => x.burns)
  return (
    <div className="evidence">
      <div className="seal">
        <b>ML-DSA-65 · 本地验签通过</b>
        <p>{when(checked)} · 主网状态请独立复验</p>
        <div className="links">
          <button onClick={() => verify(r)}>独立复验 ↗</button>
          <button onClick={() => download(r)}>下载凭证 ↓</button>
        </div>
        <details>
          <summary>查看签名凭证</summary>
          <p>本机服务签署本次采集快照。只读验签与永久存证分开核对。不能证明原帖真实或承诺兑现。</p>
          <code>{r.digest}</code>
        </details>
      </div>
      {archive && (
        <>
          <p>历史快照 · {id} · 以下状态截至采集时</p>
          {JSON.parse(r.payload).claims?.map((c, i) => (
            <blockquote key={i}>
              {c.quote}
              <p>
                {c.status} · {c.reason}
              </p>
            </blockquote>
          ))}
        </>
      )}
      <Anchor key={r.digest} receipt={r} pin={() => pin(true)} />
      <h4>X 公告线索</h4>
      {s.handle ? link('https://x.com/' + s.handle, '@' + s.handle) : <p>没有可识别的关联账号。</p>}
      {s.posts.map((x) => (
        <div key={x.id + x.seen} className="finding">
          <b>{x.mentionsMint ? '原帖包含本币地址' : '未确认指向本币'}</b>
          <blockquote>{x.text}</blockquote>
          {link(x.source, 'X 原帖')}
          <p>
            {[...new Set(x.claims.map((c) => c.kind))].join(' · ') || '未识别到支持的承诺'} · {when(x.seen)}{' '}
            采集
          </p>
          {x.claims.map((c, i) => (
            <p key={i}>
              <b>
                {c.kind} · {c.result}
              </b>
               {c.reason}
            </p>
          ))}
        </div>
      ))}
      <p>{s.limited ? '未获取完整时间线。' : ''}关联线索来自 Pump.fun 或 DEX Screener，身份未经签名确认。</p>
      <h4>Streamflow 锁仓</h4>
      {!w.locks ? (
        <p>锁仓节点暂不可用，待核实。</p>
      ) : (
        <>
          <b>
            {locked.length
              ? '采样时创建者已锁 ' +
                amount(total) +
                (BigInt(w.supply || 0) > 0n
                  ? ' 枚 · 占当前供应 ' + Number((total * 10000n) / BigInt(w.supply)) / 100 + '%'
                  : ' 枚')
              : '未确认创建者有效锁仓'}
          </b>
          <p>
            匹配 {w.locks.count} 个合约，检查前 12
            个。仅统计不可撤销、尚未开始释放且托管余额充足的创建者代币锁。不能证明 LP 锁定。
          </p>
          {w.locks.items.map((a) => (
            <div key={a.address} className="finding">
              <b>
                {a.fromCreator ? '创建者' : '其他地址'} · {amount(a.deposit)} 枚
              </b>
              <p>
                {a.canceled ? '已取消' : a.revocable ? '可撤销' : a.confirmed ? '未到释放期' : '需进一步核实'}{' '}
                · 首次释放 {when(a.cliff)}
                <br />
                托管余额 {amount(a.amount)}
              </p>
              <div className="links">
                {sol('account/' + a.address, '锁仓合约')}
                {sol('account/' + a.vault, '托管账户')}
                {a.transaction && sol('tx/' + a.transaction, '关联交易')}
              </div>
            </div>
          ))}
        </>
      )}
      <h4>创建钱包与销毁记录</h4>
      {sol('account/' + w.creator, w.creator)}
      <p>
        采样时持有 {amount(w.raw)} 枚 · {w.slot ? 'Slot ' + w.slot : '余额未确认'}
      </p>
      {!archive && form}
      {!archive && sig && (
        <button
          onClick={() => {
            change('')
            type('')
          }}
        >
          ← 返回最近交易
        </button>
      )}
      <p>
        {archive ? '历史采样' : sig ? '指定交易' : '创建钱包最多 4 笔、代币最多 2 笔及 1 笔锁仓关联交易'} ·
        已解析 {w.txs.length}/{w.attempted} 笔 ·{' '}
        {burns.length ? '本币销毁 ' + burns.length + ' 条' : '本次未确认本币销毁'}
      </p>
      {w.txs.map((tx) => (
        <div key={tx.signature} className="tx">
          {sol('tx/' + tx.signature, when(tx.time))}
          <p>
            {tx.signed ? '创建者签名' : '无创建者签名'} ·{' '}
            {tx.related ? '创建者净变动 ' + amount(tx.delta) : '未匹配本币'}
            {tx.locker ? ' · 调用 Streamflow' : ''}
          </p>
          {tx.burns.map((b, i) => (
            <b key={i}>
              已销毁 {amount(b.raw)} 枚 · {b.attributed ? '创建者执行' : '未归因给创建者'}
            </b>
          ))}
        </div>
      ))}
      {w.history?.length > 0 && (
        <details>
          <summary>历史活动 · {w.history.length} 笔</summary>
          {w.history.map((tx) => (
            <div className="tx" key={tx.signature}>
              {sol('tx/' + tx.signature, when(tx.time))}
              <p>
                创建者净变动 {amount(tx.delta)} {tx.locker ? ' · Streamflow' : ''}
              </p>
              {tx.burns.map((b, i) => (
                <b key={i}>
                  销毁 {amount(b.raw)} 枚 · {b.attributed ? '创建者执行' : '未归因给创建者'}
                </b>
              ))}
            </div>
          ))}
        </details>
      )}
      {!!w.errors.length && <p>数据缺失，暂不能下结论 · {w.errors.join('、')}</p>}
    </div>
  )
}
