import { tr } from './locale.js'
import { L } from './locale.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  ShieldCheck,
  Activity,
  Sparkles,
  GitCompareArrows,
  LayoutGrid,
  Link2,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useMarket } from './Market.jsx'
import {
  defaults,
  enrich,
  lenses,
  orders,
  radarHash,
  radarRows,
  readFilters,
  selectRows,
  thresholds,
  walletRows,
} from './discovery-model.js'
import { issuer } from './specimens.js'
import './discovery.css'

const short = (id) => id.slice(0, 5) + '…' + id.slice(-4)
const price = (n) =>
  Number.isFinite(n) ? '$' + n.toLocaleString('en-US', { maximumSignificantDigits: 5 }) : '—'
const time = (n) => new Date(n).toLocaleString('zh-CN', { hour12: false })
const age = (n) => {
  if (!n || n > Date.now()) return '—'
  const min = Math.floor((Date.now() - n) / 60000)
  return min < 60 ? min + 'm' : min < 1440 ? Math.floor(min / 60) + 'h' : Math.floor(min / 1440) + 'd'
}
function Change({ n }) {
  return (
    <span className={n > 0 ? 'mr-plus' : n < 0 ? 'mr-minus' : ''}>
      {Number.isFinite(n)
        ? (n > 0 ? '+' : '') +
          n.toLocaleString('en', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) +
          '%'
        : '—'}
    </span>
  )
}
function Flow({ p }) {
  if (!Number.isFinite(p.trades)) return '—'
  return (
    <div className="mr-flow" title={'买入 ' + p.buys + ' 笔 · 卖出 ' + p.sells + ' 笔'}>
      <span className="mr-plus">{p.buys.toLocaleString('en')}</span> /{' '}
      <span className="mr-minus">{p.sells.toLocaleString('en')}</span>
      {p.trades > 0 && <progress max={p.trades} value={p.buys} aria-label={L('买入笔数占比', 'Buy share')} />}
    </div>
  )
}
function Evidence({ p, open }) {
  return (
    <div className="mr-tags">
      {p.proofs.length > 0 && (
        <a
          href={'/?tx=' + p.proofs[0].txid + '#verify'}
          target="_blank"
          rel="noreferrer"
          className="mr-proof"
        >
          {L('主网存证 ↗', 'Proof ↗')}
        </a>
      )}
      {p.claims.length > 0 && (
        <button onClick={() => open(p)} title={p.claims[0].quote}>
          {p.claims.length}
          {L(' 条承诺', '  claims')}
        </button>
      )}
      {p.activity && (
        <button
          className="mr-sell"
          title={L('查看项目钱包与卖出记录', 'Wallet activity')}
          onClick={() => open(p)}
        >
          {p.activity.tags[0] || '资金异动'}
        </button>
      )}
      {p.live && <span className="mr-live">{L('直播中', 'Live')}</span>}
      {!p.claims.length && !p.activity && !p.proofs.length && !p.live && (
        <span className="mr-none">{L('暂无记录', 'No records')}</span>
      )}
    </div>
  )
}
function Identity({ p, Avatar, open, copy, collect }) {
  const [ref, quote] = useMarket(p.id, !!collect && (!!p.quoteAt || p.price == null || p.volume == null))
  useEffect(() => {
    if (collect && quote?.at) collect(p.id, quote)
  }, [collect, quote, p.id])
  return (
    <div ref={ref} className="mr-identity">
      <button className="mr-symbol" title={p.name || p.symbol} onClick={() => open(p)}>
        <Avatar p={p} />
        <b>{p.symbol}</b>
      </button>
      <button
        className="mr-address"
        title={p.id}
        aria-label={'复制 ' + p.symbol + ' 合约地址'}
        onClick={() => copy(p.id)}
      >
        <span>{p.id.startsWith('0x') ? 'X Layer' : 'SOL'}</span>
        {short(p.id)} <Copy size={11} />
      </button>
    </div>
  )
}
function Highlights({ rows, open, showMoves }) {
  const proof =
    rows.find((p) => p.proofs.length && p.id.startsWith('0x')) || rows.find((p) => p.proofs.length)
  const fresh = rows
    .filter((p) => p.created <= Date.now() && p.created > Date.now() - 86400000)
    .sort((a, b) => b.created - a.created)[0]
  const event = rows
    .filter((p) => p.activity)
    .sort((a, b) => Number(b.activity.total) - Number(a.activity.total))[0]
  if (!proof && !fresh && !event) return null
  return (
    <div className="mr-highlights">
      {proof && (
        <a
          className="mr-spot"
          href={'/?tx=' + proof.proofs[0].txid + '#verify'}
          target="_blank"
          rel="noreferrer"
        >
          <ShieldCheck />
          <span>
            {L('主网凭证', 'On-chain proof')}
            <b>{proof.symbol}</b>
          </span>
          <small>{L('X Layer · 复验', 'X Layer · Verify')}</small>
          <ArrowUpRight size={16} />
        </a>
      )}
      {fresh && (
        <button className="mr-spot" onClick={() => open(fresh)}>
          <Sparkles />
          <span>
            {L('最新交易池', 'Newest pool')}
            <b>{fresh.symbol}</b>
          </span>
          <small>
            {L('建池 ', 'Age ')}
            {age(fresh.created)}
          </small>
          <ArrowUpRight size={16} />
        </button>
      )}
      {event && (
        <button className="mr-spot" onClick={showMoves}>
          <Activity />
          <span>
            {L('资金异动榜首', 'Top net sales')}
            <b>{event.symbol}</b>
          </span>
          <small>
            {L('净卖出 ', 'Net sales ')}
            {Number(event.activity.total).toLocaleString('en', { maximumSignificantDigits: 3 })} OKB
          </small>
          <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  )
}
function Comparison({ items, close, usd, open, Avatar, copy }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  const fields = [
    ['价格', (p) => price(p.price)],
    ['市值', (p) => usd(p.cap)],
    ['流动性', (p) => usd(p.liquidity)],
    ['1h 涨跌', (p) => <Change n={p.change1h} />],
    ['24h 涨跌', (p) => <Change n={p.change24h} />],
    ['1h 成交额', (p) => usd(p.volume1h)],
    ['24h 成交额', (p) => usd(p.volume)],
    ['24h 买 / 卖', (p) => <Flow p={p} />],
    ['建池时间', (p) => (p.created ? time(p.created) : '—')],
    ['证据与动态', (p) => <Evidence {...{ p, open }} />],
    ['承诺核验', (p) => p.claims.map((c) => c.kind + ' · ' + c.status).join('，') || '暂无记录'],
    [
      '关联卖出',
      (p) =>
        p.activity
          ? Number(p.activity.total).toLocaleString('en', { maximumSignificantDigits: 6 }) + ' OKB'
          : '—',
    ],
    [
      '项目档案',
      (p) => (
        <button onClick={() => open(p)}>
          {L('打开档案 ', 'Open profile ')}
          <ArrowUpRight size={15} />
        </button>
      ),
    ],
  ]
  return (
    <dialog
      className="mr-compare"
      ref={ref}
      onCancel={close}
      aria-labelledby="compare-title"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="mr-bar">
          <GitCompareArrows />
          <h2 id="compare-title">{L('项目对比', 'Compare projects')}</h2>
          <button aria-label={L('关闭对比', 'Close')} onClick={close}>
            <X />
          </button>
        </div>
        <p>
          {L(
            '按合约地址比对，— 表示数据缺失。关联卖出为榜单观测窗口内发行钱包及接收地址的合计，不能全部归给发行人。',
            'Matched by address. Missing data shows as —. Sales include recipients and cannot all be attributed to the issuer.',
          )}
        </p>
        <div className="mr-scroll">
          <table>
            <thead>
              <tr>
                <th>{L('项目', 'Project')}</th>
                {items.map((p) => (
                  <th key={p.id}>
                    <Identity {...{ p, Avatar, open, copy }} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fields.map(([label, render]) => (
                <tr key={label}>
                  <th>{tr(label)}</th>
                  {items.map((p) => (
                    <td key={p.id}>{render(p)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  )
}

export function Discovery({ db, errors, saved, busy, Avatar, open, star, copy, grid, verify, usd, nav }) {
  const [filters, set] = useState(() => readFilters(location.hash))
  const [limit, more] = useState(24)
  const [picks, mark] = useState([])
  const [compare, toggle] = useState(false)
  const [advanced, expand] = useState(false)
  const [stamp, updated] = useState(null)
  useEffect(() => {
    if (!busy) updated(Date.now())
  }, [busy])
  useEffect(() => {
    const sync = () => {
      if (location.hash.startsWith('#radar')) set(readFilters(location.hash))
    }
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  const activity = useMemo(() => {
    if (!db.wallets || errors.wallets) return null
    try {
      return walletRows(db.wallets, import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT || issuer)
    } catch {
      return null
    }
  }, [db.wallets, errors.wallets])
  const [quotes, store] = useState(() => new Map())
  const collect = React.useCallback(
    (id, quote) =>
      store((prev) => {
        if (prev.get(id)?.at >= quote.at) return prev
        const next = new Map(prev)
        if (next.size >= 400) next.delete(next.keys().next().value)
        next.set(id, quote)
        return next
      }),
    [],
  )
  const rows = useMemo(
    () => radarRows(db, errors, saved, activity).map((row) => enrich(row, quotes.get(row.id))),
    [db, errors, saved, activity, quotes],
  )
  const { result, counts } = selectRows(rows, filters)
  const selected = picks.map((id) => rows.find((p) => p.id === id)).filter(Boolean)
  const patch = (values) => {
    const next = { ...filters, ...values }
    set(next)
    more(24)
    history.replaceState(null, '', '/' + radarHash(next))
  }
  function pick(id) {
    const ids = selected.map((p) => p.id)
    mark(ids.includes(id) ? ids.filter((key) => key !== id) : ids.concat(id).slice(0, 3))
  }
  const sort = (k) => patch({ sort: k, dir: filters.sort === k && filters.dir === 'desc' ? 'asc' : 'desc' })
  const sortButton = (k) => (
    <button className="mr-sort" aria-pressed={filters.sort === k} onClick={() => sort(k)}>
      {tr(orders[k])}
      {filters.sort !== k ? (
        <ArrowUpDown size={12} />
      ) : filters.dir === 'desc' ? (
        <ArrowDown size={13} />
      ) : (
        <ArrowUp size={13} />
      )}
    </button>
  )
  const movement = filters.sort === 'change24h' ? 'change24h' : 'change1h'
  const mobileKey = ['liquidity', 'cap', 'trades', 'created'].includes(filters.sort) ? filters.sort : null
  const volume = filters.sort === 'volume1h' ? 'volume1h' : 'volume'
  const active = filters.liquidity > 0 || filters.minCap > 0
  const showMoves = () => nav('榜单', 'activity')
  return (
    <div className="mr">
      <Highlights {...{ rows, open, showMoves }} />
      <div className="mr-bar">
        <div className="mr-chains" role="group" aria-label={L('选择网络', 'Network')}>
          {[
            ['all', '全部网络'],
            ['x', 'X Layer'],
            ['sol', 'Solana'],
          ].map(([key, label]) => (
            <button key={key} aria-pressed={filters.chain === key} onClick={() => patch({ chain: key })}>
              {tr(label)}
            </button>
          ))}
        </div>
        <label className="mr-search">
          <Search size={16} />
          <input
            type="search"
            aria-label={L('搜索雷达项目', 'Search radar')}
            maxLength={90}
            placeholder={L('搜索名称或合约地址', 'Search name or address')}
            value={filters.q}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
        <button className="mr-action" aria-expanded={advanced} onClick={() => expand(!advanced)}>
          <SlidersHorizontal size={16} />
          {L('筛选', 'Filters')}
          {active ? ' •' : ''}
        </button>
        <button
          className="mr-action"
          aria-label={L('复制筛选链接', 'Copy filters')}
          title={L('复制筛选链接', 'Copy filters')}
          onClick={() => copy(location.origin + '/' + radarHash(filters))}
        >
          <Link2 size={17} />
        </button>
        <button
          className="mr-action"
          aria-label={filters.mode === 'list' ? L('切换卡片', 'Cards') : L('切换列表', 'List')}
          title={filters.mode === 'list' ? L('切换卡片', 'Cards') : L('切换列表', 'List')}
          onClick={() => patch({ mode: filters.mode === 'list' ? 'cards' : 'list' })}
        >
          {filters.mode === 'list' ? <LayoutGrid size={17} /> : <List size={17} />}
        </button>
      </div>
      {advanced && (
        <div className="mr-advanced">
          {Object.entries({ minCap: '最低市值', liquidity: '最低流动性' }).map(([key, label]) => (
            <label key={key}>
              {tr(label)}
              <select value={filters[key]} onChange={(e) => patch({ [key]: Number(e.target.value) })}>
                {thresholds.map((n) => (
                  <option key={n} value={n}>
                    {n ? usd(n) : L('不限', 'Any')}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button onClick={() => patch(defaults)}>{L('重置全部', 'Reset all')}</button>
        </div>
      )}
      <div className="mr-lenses" role="group" aria-label={L('项目分类', 'Categories')}>
        {Object.entries(lenses).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={filters.lens === k}
            onClick={() =>
              patch({
                lens: k,
                ...(k === 'fresh'
                  ? { sort: 'created', dir: 'desc' }
                  : filters.lens === 'fresh' && filters.sort === 'created'
                    ? { sort: 'volume', dir: 'desc' }
                    : {}),
              })
            }
          >
            {tr(v)} <small>{counts[k]}</small>
          </button>
        ))}
      </div>
      <div className="mr-info">
        <span>
          {busy
            ? L('正在更新…', 'Updating…')
            : stamp
              ? L('最近请求 ', 'Updated ') + new Date(stamp).toLocaleTimeString('zh-CN')
              : ''}{' '}
          · {result.length}
          {L(' 个项目', '  projects')}
        </span>
        <select
          aria-label={L('排序指标', 'Sort by')}
          value={filters.sort}
          onChange={(e) => patch({ sort: e.target.value, dir: 'desc' })}
        >
          {Object.entries(orders).map(([k, label]) => (
            <option key={k} value={k}>
              {tr(label)}
            </option>
          ))}
        </select>
        <button onClick={() => sort(filters.sort)}>
          {filters.dir === 'desc' ? L('降序 ↓', 'Desc ↓') : L('升序 ↑', 'Asc ↑')}
        </button>
      </div>
      {db.wallets && !errors.wallets && !activity && (
        <p role="alert">
          {L('资金榜签名核对失败，已隐藏相关标签。', 'Could not verify the activity signature. Tags hidden.')}
        </p>
      )}
      {!result.length ? (
        <div className="mr-empty">
          {busy ? (
            L('正在读取项目…', 'Loading…')
          ) : (
            <>
              {L('没有符合当前条件的项目。', 'No matching projects.')}
              <button onClick={() => patch(defaults)}>{L('清除筛选', 'Clear filters')}</button>
            </>
          )}
        </div>
      ) : filters.mode === 'cards' ? (
        grid(result.slice(0, limit))
      ) : (
        <div className="mr-table">
          <div className="mr-row mr-head">
            <span>{L('对比', 'Pick')}</span>
            <span>{L('项目 / 地址', 'Project / Address')}</span>
            <span>{L('价格', 'Price')}</span>
            {sortButton(movement)}
            {sortButton(volume)}
            {sortButton('cap')}
            {sortButton('liquidity')}
            <span>{L('24h 买 / 卖', '24h B / S')}</span>
            <span>{L('证据与动态', 'Evidence')}</span>
            <span>{L('关注', 'Star')}</span>
          </div>
          {result.slice(0, limit).map((p) => {
            const checked = picks.includes(p.id)
            return (
              <div className="mr-row" key={p.id}>
                <button
                  className="mr-pick"
                  aria-label={'对比 ' + p.symbol}
                  disabled={!checked && selected.length >= 3}
                  aria-pressed={checked}
                  onClick={() => pick(p.id)}
                >
                  {checked && <Check size={14} />}
                </button>
                <Identity {...{ p, Avatar, open, copy, collect }} />
                <span data-label={L('价格', 'Price')}>{price(p.price)}</span>
                <span data-label={tr(orders[movement])}>
                  <Change n={p[movement]} />
                </span>
                <span className={mobileKey ? 'mr-swap-metric' : ''} data-label={tr(orders[volume])}>
                  {usd(p[volume])}
                </span>
                <span data-label={L('市值', 'MCap')}>{usd(p.cap)}</span>
                <span
                  data-label={L('流动性', 'Liquidity')}
                  title={
                    p.poolLiquidity != null
                      ? L('交易池流动性', 'Pool liquidity')
                      : p.liquidity != null
                        ? L('OKX 代币流动性', 'OKX liquidity')
                        : L('暂无数据', 'No data')
                  }
                >
                  {usd(p.liquidity)}
                </span>
                <div data-label={L('24h 买 / 卖', '24h B / S')}>
                  <Flow p={p} />
                </div>
                <div className="mr-evidence">
                  <Evidence p={p} open={open} />
                  {(filters.lens === 'fresh' || filters.sort === 'created') && p.created && (
                    <small title={time(p.created)}>
                      {L('建池 ', 'Age ')}
                      {age(p.created)}
                    </small>
                  )}
                </div>
                {mobileKey && (
                  <span className="mr-mobile-metric" data-label={tr(orders[mobileKey])}>
                    {mobileKey === 'created'
                      ? age(p.created)
                      : mobileKey === 'trades'
                        ? (p.trades?.toLocaleString('en') ?? '—')
                        : usd(p[mobileKey])}
                  </span>
                )}
                {star(p)}
              </div>
            )
          })}
        </div>
      )}
      {result.length > limit && (
        <button className="heat-more" onClick={() => more(limit + 24)}>
          {L('加载更多 · ', 'Load more · ')}
          {limit} / {result.length} <ChevronDown size={15} />
        </button>
      )}
      {!!selected.length && (
        <div className="mr-tray">
          <GitCompareArrows size={19} />
          <b>{selected.length} / 3</b>
          {selected.map((p) => (
            <button key={p.id} title={p.id} onClick={() => pick(p.id)}>
              <span>{p.symbol}</span> <X size={12} />
            </button>
          ))}
          <button className="mr-start" disabled={selected.length < 2} onClick={() => toggle(true)}>
            {L('开始对比', 'Compare')}
          </button>
          <button aria-label={L('清空对比', 'Clear picks')} onClick={() => mark([])}>
            <X size={19} />
          </button>
        </div>
      )}
      {compare && selected.length >= 2 && (
        <Comparison
          {...{ Avatar, copy, usd }}
          items={selected}
          close={() => toggle(false)}
          open={(p) => {
            toggle(false)
            open(p)
          }}
        />
      )}
      <details className="mr-help">
        <summary>{L('数据口径与证据来源', 'Data and sources')}</summary>
        <p>
          {L(
            '每分钟请求更新，行情来自不同采样时刻。缺少报价时按地址补充 OKX 可见项目行情。流动性优先使用池数据，其次为 OKX 代币口径。按合约地址去重，优先展示已收录的高成交额交易池。新池按交易池创建时间统计，不等于代币发行时间。市值和成交额以美元计，买卖按笔数计。— 表示尚未采集到对应指标。',
            'Quotes refresh every minute at different sample times. Visible rows can use OKX quotes. Pool liquidity takes priority over token liquidity. Higher-volume pools are preferred per address. Pool age differs from token age. Prices and volume in USD, buys and sells by count. A dash means unavailable.',
          )}
        </p>
        <p>
          {L(
            '承诺来自 Pump.fun 公开简介，直播来自当前在播列表。异动标签来自签名资金榜，主网存证可按交易独立复验。暂无记录不表示没有风险。筛选链接不包含关注列表或登录信息。',
            'Claims and live status come from Pump.fun. Activity uses a signed feed. Verify deployments by transaction. Missing records imply no safety guarantee. Shared filters exclude watchlists and login details.',
          )}
        </p>
        {activity && (
          <button onClick={() => verify(db.wallets)}>
            {L('查看资金榜签名 · ', 'Inspect activity proof · ')}
            {time(activity.checked)} ↗
          </button>
        )}
      </details>
    </div>
  )
}
