import { inspectReceipt, checkFingerprint, hashText } from './receipt.js'
import { issuer } from './specimens.js'

export const ixgId = '0x8d03584c698edd8bb9e53491158dbfe328460838'
export const ixgDigest = '0x249c89766375d4ed63f2a5c592066c3c92e2946a5d725b35cd87e8b85353c586'
export const subject = (s) => s.token || s.mint
export function trustedSnapshot(file, pin = issuer, digest) {
  const { fingerprint, snapshot: s } = inspectReceipt(file)
  if (!checkFingerprint(fingerprint, pin) || (digest && file.digest !== digest))
    throw Error('Unexpected proof')
  return s
}
export function checkIxg(file) {
  const s = trustedSnapshot(file, issuer, ixgDigest)
  if (s.kind !== 'statement' || s.chain !== 196 || s.token !== ixgId || !s.description.includes('0.4%'))
    throw Error()
  return s
}
// Edit the signed bytes in memory. Never submit a modified claim or a signing request.
export function compareCopy(file, percent) {
  const s = checkIxg(file)
  if (!/^\d{1,2}(?:\.\d{1,3})?$/.test(percent)) return null
  const payload = file.payload.replaceAll('0.4%', percent + '%')
  const digest = hashText(payload)
  return { digest, match: digest === file.digest, quote: s.claims[0].quote.replace('0.4%', percent + '%') }
}
export function validateVersions(files, id, pin) {
  if (!Array.isArray(files) || files.length > 10) throw Error('Invalid history')
  let previous
  return files.map((file) => {
    const s = trustedSnapshot(file, pin)
    if (
      s.section !== 'profile-version' ||
      s.kind !== 'statement' ||
      subject(s) !== id ||
      (id.startsWith('0x') ? s.chain !== 196 || s.mint !== undefined : s.token !== undefined) ||
      (s.version === 1
        ? s.previous !== null
        : typeof s.previous !== 'string' || !/^0x[a-f0-9]{64}$/.test(s.previous)) ||
      typeof s.description !== 'string' ||
      !Number.isSafeInteger(s.version) ||
      s.version < 1 ||
      !Number.isSafeInteger(s.checked) ||
      (previous &&
        (s.previous !== previous.digest ||
          s.version !== previous.s.version + 1 ||
          s.checked <= previous.s.checked))
    )
      throw Error('Invalid history')
    previous = { digest: file.digest, s, file }
    return previous
  })
}
export function diffText(before, after) {
  const a = Array.from(before),
    b = Array.from(after)
  let start = 0,
    end = 0
  while (start < a.length && a[start] === b[start]) start++
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  return [
    a.slice(0, start).join(''),
    a.slice(start, a.length - end).join(''),
    b.slice(start, b.length - end).join(''),
    a.slice(a.length - end).join(''),
  ]
}
export function eventsFor(s) {
  const rows = [],
    txids = new Set()
  function tx(id, time, title, text) {
    if (!/^0x[a-f0-9]{64}$/i.test(id) || txids.has(id) || !Number.isSafeInteger(time)) return
    txids.add(id)
    rows.push({ time, title, text, url: 'https://www.oklink.com/x-layer/tx/' + id, txid: id })
  }
  for (const c of s.claims || []) {
    if (c.mechanism) tx(c.txid, c.at, c.kind, c.quote)
    else if (Number.isSafeInteger(c.firstSeen))
      rows.push({ time: c.firstSeen, title: '首次记录声明', text: c.quote, url: c.source })
  }
  for (const r of s.records || [])
    tx(r.txid, r.time, '链上交易', '#' + r.height + ' · ' + (r.facts || []).map((f) => f.kind).join(' / '))
  if (s.observed?.first)
    rows.push({ time: s.observed.first, title: '当前版本首次采集', text: s.description, url: s.source })
  rows.push({
    time: s.checked,
    title: '签名快照',
    text: s.chain === 196 ? (s.state?.height ? 'X Layer #' + s.state.height : 'X Layer') : 'Pump.fun',
    url: s.source,
  })
  return rows.sort((a, b) => b.time - a.time)
}
export function badges(s) {
  if (s.kind !== 'passport') return []
  return [
    [s.scored > 0, 'First Verdict'],
    [s.streak >= 3, 'Triple Streak'],
    [s.scored >= 10, '10 Settled'],
    [s.avoided >= 3, 'Curve Scout'],
  ]
    .filter((x) => x[0])
    .map((x) => x[1])
}
