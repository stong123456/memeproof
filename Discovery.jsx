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
      {p.trades > 0 && <progress max={p.trades} value={p.buys} aria-label="买入笔数占比" />}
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
          主网存证 ↗
        </a>
      )}
      {p.claims.length > 0 && (
        <button onClick={() => open(p)} title={p.claims[0].quote}>
          {p.claims.length} 条承诺
        </button>
      )}
      {p.activity && (
        <button className="mr-sell" title="查看项目钱包与卖出记录" onClick={() => open(p)}>
          {p.activity.tags[0] || '资金异动'}
        </button>
      )}
      {p.live && <span className="mr-live">直播中</span>}
      {!p.claims.length && !p.activity && !p.proofs.length && !p.live && (
        <span className="mr-none">暂无记录</span>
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
            主网凭证<b>{proof.symbol}</b>
          </span>
          <small>X Layer · 复验</small>
          <ArrowUpRight size={16} />
        </a>
      )}
      {fresh && (
        <button className="mr-spot" onClick={() => open(fresh)}>
          <Sparkles />
          <span>
            最新交易池<b>{fresh.symbol}</b>
          </span>
          <small>建池 {age(fresh.created)}</small>
          <ArrowUpRight size={16} />
        </button>
      )}
      {event && (
        <button className="mr-spot" onClick={showMoves}>
          <Activity />
          <span>
            资金异动榜首<b>{event.symbol}</b>
          </span>
          <small>
            净卖出 {Number(event.activity.total).toLocaleString('en', { maximumSignificantDigits: 3 })} OKB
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
          打开档案 <ArrowUpRight size={15} />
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
          <h2 id="compare-title">项目对比</h2>
          <button aria-label="关闭对比" onClick={close}>
            <X />
          </button>
        </div>
        <p>
          按合约地址比对，—
          表示数据缺失。关联卖出为榜单观测窗口内发行钱包及接收地址的合计，不能全部归给发行人。
        </p>
        <div className="mr-scroll">
          <table>
            <thead>
              <tr>
                <th>项目</th>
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
                  <th>{label}</th>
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
      {orders[k]}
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
        <div className="mr-chains" role="group" aria-label="选择网络">
          {[
            ['all', '全部网络'],
            ['x', 'X Layer'],
            ['sol', 'Solana'],
          ].map(([key, label]) => (
            <button key={key} aria-pressed={filters.chain === key} onClick={() => patch({ chain: key })}>
              {label}
            </button>
          ))}
        </div>
        <label className="mr-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="搜索雷达项目"
            maxLength={90}
            placeholder="搜索名称或合约地址"
            value={filters.q}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
        <button className="mr-action" aria-expanded={advanced} onClick={() => expand(!advanced)}>
          <SlidersHorizontal size={16} />
          筛选{active ? ' •' : ''}
        </button>
        <button
          className="mr-action"
          aria-label="复制筛选链接"
          title="复制筛选链接"
          onClick={() => copy(location.origin + '/' + radarHash(filters))}
        >
          <Link2 size={17} />
        </button>
        <button
          className="mr-action"
          aria-label={filters.mode === 'list' ? '切换卡片' : '切换列表'}
          title={filters.mode === 'list' ? '切换卡片' : '切换列表'}
          onClick={() => patch({ mode: filters.mode === 'list' ? 'cards' : 'list' })}
        >
          {filters.mode === 'list' ? <LayoutGrid size={17} /> : <List size={17} />}
        </button>
      </div>
      {advanced && (
        <div className="mr-advanced">
          {Object.entries({ minCap: '最低市值', liquidity: '最低流动性' }).map(([key, label]) => (
            <label key={key}>
              {label}
              <select value={filters[key]} onChange={(e) => patch({ [key]: Number(e.target.value) })}>
                {thresholds.map((n) => (
                  <option key={n} value={n}>
                    {n ? usd(n) : '不限'}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button onClick={() => patch(defaults)}>重置全部</button>
        </div>
      )}
      <div className="mr-lenses" role="group" aria-label="项目分类">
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
            {v} <small>{counts[k]}</small>
          </button>
        ))}
      </div>
      <div className="mr-info">
        <span>
          {busy ? '正在更新…' : stamp ? '最近请求 ' + new Date(stamp).toLocaleTimeString('zh-CN') : ''} ·{' '}
          {result.length} 个项目
        </span>
        <select
          aria-label="排序指标"
          value={filters.sort}
          onChange={(e) => patch({ sort: e.target.value, dir: 'desc' })}
        >
          {Object.entries(orders).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <button onClick={() => sort(filters.sort)}>{filters.dir === 'desc' ? '降序 ↓' : '升序 ↑'}</button>
      </div>
      {db.wallets && !errors.wallets && !activity && <p role="alert">资金榜签名核对失败，已隐藏相关标签。</p>}
      {!result.length ? (
        <div className="mr-empty">
          {busy ? (
            '正在读取项目…'
          ) : (
            <>
              没有符合当前条件的项目。<button onClick={() => patch(defaults)}>清除筛选</button>
            </>
          )}
        </div>
      ) : filters.mode === 'cards' ? (
        grid(result.slice(0, limit))
      ) : (
        <div className="mr-table">
          <div className="mr-row mr-head">
            <span>对比</span>
            <span>项目 / 地址</span>
            <span>价格</span>
            {sortButton(movement)}
            {sortButton(volume)}
            {sortButton('cap')}
            {sortButton('liquidity')}
            <span>24h 买 / 卖</span>
            <span>证据与动态</span>
            <span>关注</span>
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
                <span data-label="价格">{price(p.price)}</span>
                <span data-label={orders[movement]}>
                  <Change n={p[movement]} />
                </span>
                <span className={mobileKey ? 'mr-swap-metric' : ''} data-label={orders[volume]}>
                  {usd(p[volume])}
                </span>
                <span data-label="市值">{usd(p.cap)}</span>
                <span
                  data-label="流动性"
                  title={
                    p.poolLiquidity != null
                      ? '交易池流动性'
                      : p.liquidity != null
                        ? 'OKX 代币流动性'
                        : '暂无数据'
                  }
                >
                  {usd(p.liquidity)}
                </span>
                <div data-label="24h 买 / 卖">
                  <Flow p={p} />
                </div>
                <div className="mr-evidence">
                  <Evidence p={p} open={open} />
                  {(filters.lens === 'fresh' || filters.sort === 'created') && p.created && (
                    <small title={time(p.created)}>建池 {age(p.created)}</small>
                  )}
                </div>
                {mobileKey && (
                  <span className="mr-mobile-metric" data-label={orders[mobileKey]}>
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
          加载更多 · {limit} / {result.length} <ChevronDown size={15} />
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
            开始对比
          </button>
          <button aria-label="清空对比" onClick={() => mark([])}>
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
        <summary>数据口径与证据来源</summary>
        <p>
          每分钟请求更新，行情来自不同采样时刻。缺少报价时按地址补充 OKX
          可见项目行情。流动性优先使用池数据，其次为 OKX
          代币口径。按合约地址去重，优先展示已收录的高成交额交易池。新池按交易池创建时间统计，不等于代币发行时间。市值和成交额以美元计，买卖按笔数计。—
          表示尚未采集到对应指标。
        </p>
        <p>
          承诺来自 Pump.fun
          公开简介，直播来自当前在播列表。异动标签来自签名资金榜，主网存证可按交易独立复验。暂无记录不表示没有风险。筛选链接不包含关注列表或登录信息。
        </p>
        {activity && (
          <button onClick={() => verify(db.wallets)}>查看资金榜签名 · {time(activity.checked)} ↗</button>
        )}
      </details>
    </div>
  )
}
