import { tr } from './locale.js'
import { L } from './locale.js'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  Radio,
  RefreshCw,
  ChevronDown,
  Clock3,
  ScanLine,
  SearchCheck,
  Boxes,
  Check,
  ListFilter,
} from 'lucide-react'

const time = (n) => new Date(n).toLocaleString('zh-CN', { hour12: false })
const short = (a) => a.slice(0, 4) + '…' + a.slice(-4)
function Status({ status }) {
  const partial = status === '部分佐证'
  const confirmed = status === '状态已核实'
  const Icon = confirmed ? Check : partial ? SearchCheck : Clock3
  return (
    <span className={'status ' + (confirmed ? 'confirmed' : partial ? 'partial' : '')}>
      <Icon size={14} />
      {tr(status)}
    </span>
  )
}

export function Radar({ db, busy, refresh, errors, open, Avatar, children }) {
  const [filter, select] = useState('全部类型')
  const [more, expand] = useState(false)
  const { claims, pump = [] } = db
  const rows = (claims?.feed || []).flatMap((p) => p.claims.map((c, i) => ({ p, c, i })))
  const types = [...new Set(['全部类型', ...rows.map(({ c }) => c.kind), filter])]
  const visible = rows.filter(({ c }) => filter === '全部类型' || filter === c.kind)
  const stale = errors.claims || claims?.error
  return (
    <div className="dashboard">
      <div className="radar">
        <div className="toolbar">
          <Radio size={26} strokeWidth={2.5} />
          <h2>{L('承诺动态', 'Claim feed')}</h2>
          {claims?.checked > 0 && !stale && (
            <span className="online" title={'最近采集 ' + time(claims.checked)}>
              <i />
              {L('追踪中', 'Live')}
            </span>
          )}
          <div className="select">
            <ListFilter size={16} />
            {tr(filter)}
            <ChevronDown size={15} />
            <select
              aria-label={L('筛选承诺类型', 'Claim type')}
              value={filter}
              onChange={(e) => {
                select(e.target.value)
                expand(false)
              }}
            >
              {types.map((type) => (
                <option key={type} value={type}>
                  {tr(type)}
                </option>
              ))}
            </select>
          </div>
          <button className="refresh" aria-label={L('刷新动态', 'Refresh')} onClick={refresh} disabled={busy}>
            <RefreshCw size={16} className={busy ? 'spin' : ''} />
          </button>
        </div>
        <div className="ledger">
          <div className="labels">
            <span>{L('项目', 'Project')}</span>
            <span>{L('承诺类型', 'Type')}</span>
            <span>{L('声明原文', 'Original claim')}</span>
            <span>{L('核验状态', 'Status')}</span>
            <span />
          </div>
          {stale && (
            <p>{L('采集暂不可用，已有内容仅供历史回看。', 'Source offline. Showing previous records.')}</p>
          )}
          {!visible.length && (
            <p>
              {!claims && !stale
                ? L('正在读取 Pump.fun 公开声明…', 'Reading Pump.fun profiles…')
                : L(
                    '暂无匹配的公开声明。可通过凭证样例体验复验。',
                    'No matching claims. Try an archived proof.',
                  )}
            </p>
          )}
          {visible.slice(0, more ? undefined : 5).map(({ p, c, i }) => {
            const project = pump.find((x) => x.id === p.id) || p
            return (
              <button className="claim-row" key={p.id + i} onClick={() => open(project)}>
                <div className="token">
                  <Avatar p={project} />
                  <div>
                    <b>{p.symbol}</b>
                    <small>{short(p.id)}</small>
                  </div>
                </div>
                <span className={'kind ' + (c.key === 'live' ? 'live' : '')}>{tr(c.kind)}</span>
                <span className="quote" title={c.quote}>
                  {c.quote}
                </span>
                <Status status={c.status} />
                <ArrowUpRight size={18} />
              </button>
            )
          })}
          {visible.length > 5 && (
            <button className="expand" onClick={() => expand(!more)}>
              {more
                ? L('收起动态', 'Show fewer')
                : L('查看全部 ', 'Show all ') + visible.length + L(' 条', '')}
              <ChevronDown size={16} />
            </button>
          )}
        </div>
        <p className="caption">
          {L('Pump.fun 简介 · 含历史采集', 'Pump.fun profiles · Includes archived records')}
          {claims?.checked ? ' · ' + time(claims.checked) + L(' 更新', '') : ''}
          {L(' · 未经项目方签名', ' · Not signed by issuers')}
        </p>
      </div>
      {children}
    </div>
  )
}
