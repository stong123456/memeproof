import React, { useState, useEffect } from 'react'
import { Download, Link2, CheckCircle2, ShieldCheck, Share2 } from 'lucide-react'
import { L, en, stamp } from './locale.js'
import { badges, subject, ixgDigest, trustedSnapshot, checkIxg } from './proof-model.js'
import { issuer } from './specimens.js'
import { loadText } from './storage.js'
import { download } from './Verifier.jsx'

// Only loopback development servers may provide an ephemeral local signer.
export const pin =
  import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT ||
  (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    ? await readFile('/api/signer')
        .then((v) => v.fingerprint)
        .catch(() => issuer)
    : issuer)
export async function readFile(path) {
  const r = await fetch(path, { signal: AbortSignal.timeout(18000), redirect: 'error' })
  if (!r.ok) throw Error()
  return r.json()
}
export function pulse(event) {
  const id = loadText('mp:opt-in')
  if (!id || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return
  fetch('/api/pulse', {
    method: 'POST',
    headers: { 'X-MP-Event': event, ...(event === 'visit' ? { 'X-MP-Visit': id } : {}) },
    credentials: 'omit',
  }).catch(() => {})
}
function dataFor(s) {
  if (s.kind === 'passport')
    return {
      title: 'Quantum Passport',
      id: 'Account SHA-256 · ' + s.account,
      labels: [
        [L('命中率', 'Accuracy'), s.accuracy],
        [L('已结算', 'Settled'), s.scored],
        [L('连中', 'Streak'), s.streak],
      ],
      note:
        badges(s).join('   /   ') ||
        L('首个徽章需要一次有效结算', 'Complete one settled pick to earn your first badge'),
    }
  const claims = (s.claims || []).filter((c) => !c.mechanism)
  const count = claims.filter((c) => ['按期完成', '逾期完成', '状态已核实'].includes(c.status)).length
  return {
    title:
      (s.symbol
        ? String(s.symbol)
            .replace(/[^a-zA-Z0-9.一-鿿_-]/g, '')
            .slice(0, 14) + ' · '
        : '') + (s.chain === 196 ? 'X Layer' : 'Pump.fun'),
    id: subject(s),
    labels: [
      [L('公开声明', 'Claims'), claims.length],
      [L('已核实状态', 'Confirmed'), count],
      [L('机制记录', 'Mechanisms'), (s.claims || []).length - claims.length],
    ],
    note: s.ratio
      ? L('区间回购比例', 'Observed buybacks') +
        '  ' +
        s.ratio.ratio +
        '%   /   ' +
        L('目标', 'Target') +
        '  0.4%'
      : L('状态已核实不等于全部按期完成', 'A confirmed state does not establish timely delivery.'),
  }
}
async function poster(s, file, url) {
  const QR = (await import('qrcode')).default
  const { title, id, labels, note } = dataFor(s)
  const c = document.createElement('canvas')
  c.width = 1200
  c.height = 950
  const g = c.getContext('2d')
  const box = (x, y, w, h, r, color) => {
    g.fillStyle = color
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  const text = (v, x, y, size, color = '#151512', width = 1060, font = 'Arial') => {
    g.fillStyle = color
    g.font = 'bold ' + size + 'px ' + font
    g.fillText(String(v), x, y, width)
  }
  box(0, 0, 1200, 950, 0, '#ffe040')
  box(38, 38, 1124, 874, 36, '#161614')
  box(38, 38, 1114, 864, 36, '#fffdf5')
  const logo = new Image()
  logo.src = '/duck-180.png'
  await logo.decode()
  g.drawImage(logo, 85, 80, 78, 78)
  text('MemeProof', 178, 134, 46)
  box(725, 88, 369, 58, 20, '#daf6e6')
  text('ML-DSA-65   /   VERIFIED', 751, 126, 25, '#116140')
  text(title, 90, 262, 78)
  text(id, 92, 322, 28, '#51514c', 996, 'monospace')
  labels.forEach(([label, value], i) => {
    const x = 88 + 344 * i
    box(x, 370, 316, 150, 20, ['#ede8ff', '#fff0b2', '#ddf5e7'][i])
    text(label, x + 25, 417, 25)
    text(value, x + 25, 491, 55)
  })
  text(note, 90, 579, 31, '#33332b', 990)
  text('SHA-256', 90, 663, 22)
  text(file.digest.slice(0, 34), 90, 701, 26, '#51514c', 675, 'monospace')
  text(file.digest.slice(34), 90, 734, 26, '#51514c', 675, 'monospace')
  text(new Date(s.checked).toISOString().slice(0, 19).replace('T', ' ') + ' UTC', 90, 784, 24)
  text(
    L('快照仅验证完整性，不保证投资安全。', 'Checks record integrity only. Not investment advice.'),
    90,
    840,
    23,
    '#55554b',
    690,
  )
  const qr = await QR.toCanvas(url, { width: 240, margin: 4, errorCorrectionLevel: 'M' })
  g.drawImage(qr, 843, 611)
  text(location.hostname, 878, 866, 24, '#151512', 204)
  const a = document.createElement('a')
  a.href = c.toDataURL('image/png')
  a.download = 'MemeProof-' + file.digest.slice(2, 12) + '.png'
  a.click()
  pulse('card')
}
export function PassportData({ s }) {
  const { id, labels, note } = dataFor(s)
  return (
    <div className="v7-pass">
      <b>QUANTUM PASSPORT &nbsp; / &nbsp; X LAYER</b>
      <code>{id}</code>
      <div>
        {labels.map(([name, n]) => (
          <span key={name}>
            {name}
            <strong>{n}</strong>
          </span>
        ))}
      </div>
      <p>{note}</p>
      {s.outcomes?.length > 0 && (
        <details>
          <summary>
            {L('全部判断', 'All picks')} · {s.outcomes.length}
          </summary>
          {s.outcomes.map((r) => (
            <p key={r.digest}>
              {stamp(r.checked)} · {r.status}
              <code>{r.digest}</code>
            </p>
          ))}
        </details>
      )}
    </div>
  )
}
export function Cards({ file, s, shared = false }) {
  const fixed = file.digest === ixgDigest
  const [ready, set] = useState(fixed || shared),
    [busy, spin] = useState(false),
    [info, say] = useState('')
  const url = location.origin + '/' + (en ? '?lang=en' : '') + (fixed ? '#lab' : '#proof?q=' + file.digest)
  async function run(action) {
    spin(true)
    say('')
    try {
      if (fixed) checkIxg(file)
      else trustedSnapshot(file, pin)
      if (action === 'share') {
        const r = await fetch('/api/shared', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-MemeProof-Share': 'public' },
          body: JSON.stringify(file),
          signal: AbortSignal.timeout(16000),
        })
        if (!r.ok) throw Error()
        const data = await r.json()
        if (data.digest !== file.digest) throw Error()
        set(true)
        say(
          data.persistent
            ? L('已生成 30 天公开链接', 'Public link created for 30 days')
            : L('本地临时链接，重启后失效', 'Local link only, expires on restart'),
        )
      } else if (action === 'copy') {
        try {
          await navigator.clipboard.writeText(url)
          say(L('链接已复制', 'Link copied'))
        } catch {
          window.prompt(L('复制链接', 'Copy link'), url)
        }
      } else await poster(s, file, url)
    } catch {
      say(L('暂时无法生成，请下载原件留存。', 'Unavailable. Download the original for safekeeping.'))
    } finally {
      spin(false)
    }
  }
  return (
    <div className="v7-share">
      <div className="v7-actions">
        <button onClick={() => download(file)}>
          <Download size={15} />
          {L('下载签名原件', 'Signed JSON')}
        </button>
        {ready ? (
          <>
            <button disabled={busy} onClick={() => run('copy')}>
              <Link2 size={15} />
              {L('复制核验链接', 'Copy proof link')}
            </button>
            <button disabled={busy} onClick={() => run('poster')}>
              <Share2 size={15} />
              {L('下载分享海报', 'Save poster')}
            </button>
          </>
        ) : (
          <button disabled={busy} onClick={() => run('share')}>
            <Share2 size={15} />
            {L('公开这份快照 30 天', 'Publish for 30 days')}
          </button>
        )}
      </div>
      {!fixed && (
        <p>
          {s.kind === 'passport'
            ? L('含钱包地址摘要和战绩，不含理由。', 'Includes hashed account and results, excludes reasons. ')
            : L('含公开项目资料和交易依据。', 'Includes public project data. ')}
          {L(
            '持链接者可保存副本。链接过期后仍可用原件复验。',
            'Anyone with the link can save a copy. Files remain verifiable offline.',
          )}
        </p>
      )}
      <div role="status">{info}</div>
    </div>
  )
}
export function Shared({ verify }) {
  const digest = new URLSearchParams(location.hash.split('?')[1]).get('q')
  const [data, set] = useState(null)
  useEffect(() => {
    let live = true
    set(null)
    if (!/^0x[0-9a-f]{64}$/.test(digest)) {
      set(false)
      return
    }
    readFile('/api/shared?q=' + digest)
      .then((file) => {
        const s = trustedSnapshot(file, pin, digest)
        if (!['passport', 'statement'].includes(s.kind) || s.section) throw Error()
        if (live) set({ s, file })
      })
      .catch(() => {
        if (live) set(false)
      })
    return () => {
      live = false
    }
  }, [digest])
  if (!data)
    return (
      <p role="status">
        {data === false
          ? L(
              '链接已过期或凭证校验失败。请使用下载的原件。',
              'Expired or unverifiable. Use the downloaded file.',
            )
          : L('正在核对签名…', 'Checking signature…')}
      </p>
    )
  const { s, file } = data
  return (
    <article className="v7-shared">
      <h2>
        <CheckCircle2 /> {L('签名与摘要已核对', 'Signature and digest verified')}
      </h2>
      <p>{stamp(s.checked)} · ML-DSA-65</p>
      {s.kind === 'passport' ? (
        <PassportData s={s} />
      ) : (
        <>
          <code>{subject(s)}</code>
          <blockquote>{s.description}</blockquote>
          {s.claims.map((c, i) => (
            <p key={i}>
              <b>{c.status}</b> · {c.quote}
            </p>
          ))}
        </>
      )}
      <p>
        {L(
          '本地核对平台签名。此结果不表示已上链，也不代表项目方背书。',
          'Local platform signature check. No deployment or issuer endorsement implied.',
        )}
      </p>
      <button className="black" onClick={() => verify(file)}>
        <ShieldCheck size={17} />
        {L('用 X Layer 主网复验', 'Verify on X Layer')}
      </button>
      <Cards key={file.digest} {...{ file, s }} shared />
    </article>
  )
}
