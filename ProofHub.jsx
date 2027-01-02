import React, { useEffect, useState, useMemo } from 'react'
import {
  FlaskConical,
  History,
  CheckCircle2,
  CircleAlert,
  ArrowUpRight,
  ArrowRight,
  RotateCcw,
  ShieldCheck,
  ScanLine,
  LoaderCircle,
} from 'lucide-react'
import { L, stamp, en } from './locale.js'
import { checkIxg, compareCopy, eventsFor, diffText, validateVersions, ixgId } from './proof-model.js'
import { verifiedBlock } from './specimens.js'
import { proofFields } from './receipt.js'
import { safeLink } from './links.js'
import { pin, Cards, readFile, pulse } from './Cards.jsx'
import { loadText, storeText } from './storage.js'
import './proof-hub.css'

const short = (x) => x.slice(0, 10) + '…' + x.slice(-6)
function List({ s }) {
  const rows = eventsFor(s)
  const [all, expand] = useState(false)
  return (
    <div className="v7-events">
      {(all ? rows : rows.slice(0, 4)).map((row, i) => (
        <div key={i}>
          <time>{stamp(row.time)}</time>
          <div>
            <b>
              {en
                ? {
                    签名快照: 'Signed snapshot',
                    首次记录声明: 'Claim observed',
                    链上交易: 'Transaction',
                    发行钱包回购转黑洞: 'Issuer buyback to burn address',
                    当前版本首次采集: 'Version first seen',
                  }[row.title] || row.title
                : row.title}
            </b>
            <p>{row.text}</p>
          </div>
          {safeLink(row.url, ['web3.okx.com', 'www.oklink.com', 'pump.fun', 'x.com']) && (
            <a href={row.url} target="_blank" rel="noreferrer">
              {row.txid ? short(row.txid) : L('来源', 'Source')}
              <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      ))}
      {rows.length > 4 && (
        <button onClick={() => expand(!all)}>
          {all ? L('收起', 'Collapse') : L('查看全部记录', 'All events') + ' (' + rows.length + ')'}
        </button>
      )}
    </div>
  )
}
export function TimeMachine({ s, file, versions, verify }) {
  const stack = useMemo(() => {
    try {
      return validateVersions(versions, s.token || s.mint, pin)
    } catch {
      return null
    }
  }, [versions, s])
  return (
    <details className="v7-timeline">
      <summary>
        <History size={19} />
        {L('项目时光机', 'Project timeline')}{' '}
        <span>
          {L('签名版本', 'Versions')} {stack?.length ?? '—'} · {L('查看历史与海报', 'History & poster')}
        </span>
      </summary>
      <p>
        {L(
          '按采集时间排列。保留近 30 天有更新的最多 10 个简介版本，不能还原采样间的变化。独立签名由采集服务生成。',
          'Up to 10 profile versions in an active 30-day window. Signatures are from the observer. Changes between samples may be missed.',
        )}
      </p>
      {!stack && <p role="alert">{L('版本记录暂不可用或校验失败。', 'History unavailable or invalid.')}</p>}
      {stack?.map(({ s: v, file: f }, i) => (
        <details key={f.digest}>
          <summary>
            v{v.version} · {stamp(v.checked)} · {short(f.digest)}
          </summary>
          {i > 0 ? (
            <Diff a={stack[i - 1].s.description} b={v.description} />
          ) : (
            <blockquote>{v.description || L('简介为空', 'Empty profile')}</blockquote>
          )}
          {v.previous && (
            <code>
              {L('前一版本', 'Previous')} · {v.previous}
            </code>
          )}
          <button onClick={() => verify(f)}>{L('核验此版本', 'Verify version')} ↗</button>
        </details>
      ))}
      <List s={s} />
      <Cards key={file.digest} {...{ s, file }} />
    </details>
  )
}
function Diff({ a, b }) {
  const [start, old, next, end] = diffText(a, b)
  return (
    <blockquote>
      {start}
      <del>{old}</del>
      <ins>{next}</ins>
      {end}
    </blockquote>
  )
}
export function Lab({ full = false, nav, verify }) {
  const [file, set] = useState(),
    [percent, edit] = useState('0.4'),
    [block, result] = useState(null),
    [busy, spin] = useState(false)
  useEffect(() => {
    let live = true
    readFile('/ixg.json')
      .then((f) => {
        checkIxg(f)
        if (live) set(f)
      })
      .catch(() => {
        if (live) set(false)
      })
    return () => {
      live = false
    }
  }, [])
  const s = useMemo(() => file && checkIxg(file), [file])
  const change = useMemo(() => file && compareCopy(file, percent), [file, percent])
  async function check() {
    spin(true)
    result(null)
    try {
      const r = await fetch('/api/recheck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proofFields(file)),
        signal: AbortSignal.timeout(40000),
      })
      if (!r.ok) throw Error()
      result(verifiedBlock(await r.json()))
    } catch {
      result(false)
    } finally {
      spin(false)
    }
  }
  if (!s)
    return (
      <div className="v7-lab">
        {file === false
          ? L('无法验证 IXG 原件，请刷新重试。', 'IXG verification failed. Reload to retry.')
          : L('正在核对 IXG 签名…', 'Checking IXG…')}
      </div>
    )
  const changed = percent !== '0.4'
  return (
    <>
      <div className={'v7-lab' + (full ? ' v7-full' : '')}>
        <div className="v7-intro">
          <div className="v7-kicker">
            <FlaskConical size={17} /> QUANTUM PROOF LAB
          </div>
          <h2>{L('如果回购比例被改了？', 'What if the claim changes?')}</h2>
          <p>
            {L(
              'IXG 的公开简介写着每笔交易的 0.4% 用于回购销毁。试着修改本地副本，原件始终保留。',
              'IXG says 0.4% of each trade goes to buybacks and burns. Edit a local copy. The original stays intact.',
            )}
          </p>
          {!full && (
            <button onClick={() => nav('验证实验室')}>
              {L('查看原话与回购交易', 'Inspect the claim & trades')} <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="v7-paper">
          <div className="v7-line">
            <b>
              IXG <em> / </em> {L('回购比例', 'Buyback rate')}
            </b>
            <label>
              <input
                aria-label={L('修改回购比例', 'Edit rate')}
                value={percent}
                inputMode="decimal"
                maxLength={6}
                onChange={(e) => edit(e.target.value)}
              />
              %
            </label>
            <button onClick={() => edit(changed ? '0.4' : '0.8')}>
              {changed ? <RotateCcw size={15} /> : null}
              {changed ? L('恢复原件', 'Restore') : L('改成 0.8%', 'Try 0.8%')}
            </button>
          </div>
          <div className={'v7-check ' + (change?.match ? '' : 'v7-changed')} role="status">
            {change?.match ? <CheckCircle2 size={19} /> : <CircleAlert size={19} />}
            <b>
              {!change
                ? L('请输入 0 至 99.999 的数字', 'Enter 0 to 99.999')
                : change.match
                  ? L('原件签名有效', 'Original verified')
                  : L('副本与签名不匹配', 'Signature mismatch')}
            </b>
            <code>{change && short(change.digest)}</code>
          </div>
          {changed && change && (
            <p className="v7-copy">
              {L('本地副本', 'Local copy')} · {change.quote}
            </p>
          )}
          <div className="v7-line v7-main">
            <button disabled={busy || changed} onClick={check}>
              {busy ? <LoaderCircle className="spin" size={15} /> : <ScanLine size={15} />}
              {L('主网验签', 'Check on X Layer')}
            </button>
            <span role="status">
              {changed
                ? L('仅本地修改', 'Local edit only')
                : block === false
                  ? L('暂时无法核对，请重试', 'Unavailable, retry')
                  : block
                    ? '✓ X Layer #' + block
                    : L('只读 · 无 Gas', 'Read only · No gas')}
            </span>
            <button onClick={() => verify(file)}>{L('查看签名', 'Signature')} ↗</button>
          </div>
        </div>
      </div>
      {full && (
        <article className="v7-case">
          <div className="v7-line">
            <h2>{L('IXG 回购记录', 'IXG buyback review')}</h2>
            <a href={'/token/xlayer/' + ixgId}>{L('最新档案', 'Live profile')} ↗</a>
          </div>
          <code>{ixgId}</code>
          <blockquote>{s.claims[0].quote}</blockquote>
          <p>
            {L('采集于', 'Observed')} {stamp(s.checked)} ·{' '}
            <a href={s.source} target="_blank" rel="noreferrer">
              {L('OKX 项目资料', 'OKX profile')} ↗
            </a>
          </p>
          <div className="v7-kpis">
            {[
              [L('公开比例', 'Claimed'), '0.4%'],
              [L('区间回购比例', 'Observed'), s.ratio.ratio + '%'],
              [L('区间目标', 'Target'), Number(s.ratio.target).toFixed(4) + ' OKB'],
              [L('发行钱包支出', 'Issuer paid'), Number(s.ratio.paid).toFixed(4) + ' OKB'],
            ].map(([a, b]) => (
              <div key={a}>
                {a}
                <strong>{b}</strong>
              </div>
            ))}
          </div>
          <p>
            {L('区块', 'Blocks')} #{s.ratio.start} – #{s.ratio.end} · {s.ratio.trades} {L('笔交易', 'trades')}{' '}
            · {s.ratio.buys} {L('笔回购', 'buybacks')}
          </p>
          <p>
            {L(
              '本区间已核对的支出低于目标。仅统计已识别路由下发行钱包直接回购并转入黑洞的交易。领取与支出可能跨期，不能判定全期违约。',
              'Observed spending is below the target in this window. Only recognized direct issuer buybacks sent to a burn address count. Timing can cross windows. Overall delivery remains unresolved.',
            )}
          </p>
          <details>
            <summary>{L('复核计算和证据范围', 'Calculation and limits')}</summary>
            <p>
              {s.ratio.paid} ÷ {s.ratio.volume} × 100% ≈ {s.ratio.ratio}% ·{' '}
              {L('百分比截取至小数点后六位', 'Percentage truncated to six decimal places')}
            </p>
            <p>
              {L(
                '下面是已关联的部分交易，非全部统计样本。平台使用 ML-DSA-65 签署采集记录。验签证明原件未改变，不确认项目方身份、声明真实性或存证交易。',
                'The linked transactions are examples from the window. ML-DSA-65 verifies the observer’s signed record, not the issuer, truth of the claim or a deployment.',
              )}
            </p>
            <code>{file.digest}</code>
          </details>
          <Cards {...{ s, file }} />
          <h3>{L('项目时光机', 'Project timeline')}</h3>
          <List s={s} />
        </article>
      )}
    </>
  )
}

export function Transparency() {
  const [data, set] = useState(),
    [enabled, toggle] = useState(!!loadText('mp:opt-in'))
  function load() {
    readFile('/api/usage')
      .then(set)
      .catch(() => set(false))
  }
  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [])
  const u = data?.activity,
    d = data?.deployment
  return (
    <article className="v7-usage">
      <div className="v7-line">
        <h2>{L('透明度看板', 'Transparency')}</h2>
        <button onClick={load}>{L('刷新', 'Refresh')} ↻</button>
      </div>
      <p>
        {L(
          '按 UTC 自然日统计。操作次数包含重复请求，不代表真人或链上交易。',
          'UTC day. Requests can repeat. They do not measure people or on-chain transactions.',
        )}
      </p>
      <div className="v7-kpis">
        {[
          [L('自愿统计浏览器', 'Opt-in browsers'), u?.visits],
          [
            L('昨日浏览器今日回访', 'Returning since yesterday'),
            u?.prior ? u.returns + ' / ' + u.prior : null,
          ],
          [L('登录钱包', 'Sign-in wallets'), u?.login],
          [L('搜索与档案请求', 'Search & profile reads'), u?.lookup],
          [L('成功复验请求', 'Proof checks'), u?.verify],
          [L('生成护照', 'Passports issued'), u?.passport],
          [L('公开分享请求', 'Publish requests'), u?.share],
          [L('海报导出 · 自愿统计', 'Poster exports · opt-in'), u?.card],
          [L('云端关注总数', 'Saved entries · total'), u?.follows],
          [L('多版本项目', 'Revised profiles'), u?.revisions],
          [L('资金记录总数', 'Flow records'), u?.flows],
          [L('存证发起钱包', 'Deployers'), d?.deployers],
          [
            L('部署费用 · OKB', 'Deployment fees · OKB'),
            d?.gasWei ? (Number(d.gasWei) / 1e18).toPrecision(5) : null,
          ],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <strong>{n ?? '—'}</strong>
          </div>
        ))}
      </div>
      <p>
        {L(
          '后五项独立于今日活动。部署数据取最近最多 20 笔已登记交易的主网回执。费用为 gasUsed × effectiveGasPrice 之和。多版本项目统计最近 30 天有新增版本的档案。— 表示数据不足。',
          'Last five figures are independent of daily counts. Fees sum gasUsed × effectiveGasPrice across up to 20 recent registered deployments. Revised profiles cover active 30-day history. — means unavailable.',
        )}
      </p>
      <button
        aria-pressed={enabled}
        onClick={() => {
          if (!enabled && (navigator.globalPrivacyControl || navigator.doNotTrack === '1')) return
          if (storeText('mp:opt-in', enabled ? '' : crypto.randomUUID())) {
            toggle(!enabled)
            if (!enabled) pulse('visit')
          }
        }}
      >
        {enabled
          ? L('关闭匿名访问统计', 'Disable anonymous visit counts')
          : L('自愿加入匿名访问统计', 'Opt in to anonymous visit counts')}
      </button>
      <p>
        {L(
          '默认关闭。开启后以随机浏览器标识统计回访，服务端只保存散列值约 48 小时。海报仅计次数。尊重浏览器禁止追踪设置。',
          'Off by default. A random browser ID counts returns. The server keeps its hash for about 48 hours. Poster exports are counted in aggregate. Do Not Track is respected.',
        )}
      </p>
    </article>
  )
}
