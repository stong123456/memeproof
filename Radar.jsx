import React, { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  Radio,
  RefreshCw,
  ChevronDown,
  Clock3,
  ScanLine,
  SearchCheck,
  Boxes,
  Check,
  ListFilter,
  ShieldCheck,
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
      {status}
    </span>
  )
}

export function Radar({ db, busy, refresh, errors, open, Avatar, verify }) {
  const [filter, select] = useState('全部类型')
  const [more, expand] = useState(false)
  const { claims, pump = [], block } = db
  const rows = (claims?.feed || []).flatMap((p) => p.claims.map((c, i) => ({ p, c, i })))
  const types = [...new Set(['全部类型', ...rows.map(({ c }) => c.kind), filter])]
  const visible = rows.filter(({ c }) => filter === '全部类型' || filter === c.kind)
  const stale = errors.claims || claims?.error
  return (
    <div className="dashboard">
      <div className="radar">
        <div className="toolbar">
          <Radio size={26} strokeWidth={2.5} />
          <h2>承诺动态</h2>
          {claims?.checked > 0 && !stale && (
            <span className="online" title={'最近采集 ' + time(claims.checked)}>
              <i />
              追踪中
            </span>
          )}
          <div className="select">
            <ListFilter size={16} />
            {filter}
            <ChevronDown size={15} />
            <select
              aria-label="筛选承诺类型"
              value={filter}
              onChange={(e) => {
                select(e.target.value)
                expand(false)
              }}
            >
              {types.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </div>
          <button className="refresh" aria-label="刷新动态" onClick={refresh} disabled={busy}>
            <RefreshCw size={16} className={busy ? 'spin' : ''} />
          </button>
        </div>
        <div className="ledger">
          <div className="labels">
            <span>项目</span>
            <span>承诺类型</span>
            <span>声明原文</span>
            <span>核验状态</span>
            <span />
          </div>
          {stale && <p>采集暂不可用，已有内容仅供历史回看。</p>}
          {!visible.length && (
            <p>
              {!claims && !stale
                ? '正在读取 Pump.fun 公开声明…'
                : '暂无匹配的公开声明。可通过凭证样例体验复验。'}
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
                <span className={'kind ' + (c.key === 'live' ? 'live' : '')}>{c.kind}</span>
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
              {more ? '收起动态' : '查看全部 ' + visible.length + ' 条'}
              <ChevronDown size={16} />
            </button>
          )}
        </div>
        <p className="caption">
          Pump.fun 简介 · 含历史采集{claims?.checked ? ' · ' + time(claims.checked) + ' 更新' : ''} ·
          未经项目方签名
        </p>
      </div>
      <div className="side">
        <div className="pq-card">
          <img src="/proof.svg" alt="" />
          <span className="protocol">
            <ShieldCheck size={15} /> ML-DSA-65
          </span>
          <h2>抗量子凭证</h2>
          <p>
            核对签名与原始快照，
            <br />在 X Layer 主网复验。
          </p>
          <button className="black" onClick={() => verify(true)}>
            <ScanLine size={18} />
            验证凭证
            <ArrowRight size={18} />
          </button>
        </div>
        <div className="network">
          <Boxes size={22} />
          <b>X Layer 主网</b>
          {block ? (
            <a
              href={'https://www.oklink.com/x-layer/block/' + block.height}
              target="_blank"
              rel="noreferrer"
              title={time(block.time)}
            >
              {errors.block ? '上次 ' : ''}#{block.height}
              <ArrowUpRight size={15} />
            </a>
          ) : (
            <small>{errors.block ? '暂不可用' : '同步中…'}</small>
          )}
        </div>
      </div>
    </div>
  )
}
