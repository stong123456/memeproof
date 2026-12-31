import React, { useState, useEffect } from 'react'
import { Flame } from 'lucide-react'
import { rank } from './rank.js'
import './heat.css'
export function Heat({ db, errors, busy, Avatar, Chart, open, usd }) {
  const [source, select] = useState('okx'),
    [full, expand] = useState(false)
  const ok = source === 'okx'
  const live = ok && !errors.okx && db.okx?.rows?.length && Date.now() - db.okx.at < 900000
  const fallback = ok && !live
  const rows = live
    ? rank(db.okx.rows.map((p) => ({ ...p, volume: p.volume1h })))
    : rank(db[fallback ? 'x' : source] || [])
  const pump = source === 'pump'
  useEffect(() => {
    if (location.hash === '#heat') document.getElementById('heat').scrollIntoView()
  }, [])
  return (
    <article id="heat">
      <div className="row">
        <h2>
          <Flame fill="#ff854a" />
          项目热度榜
        </h2>
        <div className="heat-switch">
          {['okx', 'pump', 'x'].map((k) => (
            <button
              key={k}
              aria-pressed={source === k}
              onClick={() => {
                select(k)
                expand(false)
              }}
            >
              {k === 'okx' ? 'X Layer · OKX' : k === 'pump' ? 'Pump.fun' : '全币种 · 24h'}
            </button>
          ))}
        </div>
      </div>
      <p>
        {live ? (
          <>
            <a
              href="https://web3.okx.com/zh-hans/token/x-layer"
              target="_blank"
              rel="noreferrer"
              className="okx-market"
            >
              OKX Wallet 热门代币 ↗
            </a>{' '}
            · 按公开样本近 1 小时成交额排序 · {db.okx.stale ? '上次成功采集' : '采集于'}{' '}
            {new Date(db.okx.at).toLocaleTimeString('zh-CN')}
          </>
        ) : (
          <>
            {fallback ? 'OKX 暂不可用，切换至 ' : ''}
            {pump ? 'Pump.fun 在播样本' : 'X Layer · GeckoTerminal 活跃池样本，同币取最高成交池'} · 近 24
            小时成交额排名
          </>
        )}
        。热度不代表信誉。
      </p>
      {errors[fallback ? 'x' : source] ? (
        <p role="alert">行情更新失败，暂不展示旧排名。</p>
      ) : !rows.length ? (
        <p>{busy ? '正在读取行情…' : '当前没有可排名的实时成交数据。'}</p>
      ) : (
        <>
          <div className="heat-line heat-head">
            <span>排名</span>
            <span>项目</span>
            <span>{live ? '1h' : '24h'} 成交额</span>
            <span>行情</span>
          </div>
          {rows.slice(0, full ? 10 : 5).map((p, i) => (
            <div className="heat-line" key={p.id}>
              <b className={i < 3 ? 'podium' : ''}>{i + 1}</b>
              <button onClick={() => open(live ? { ...p, volume: null } : p)}>
                <Avatar p={p} />
                <div>
                  <strong>{p.symbol}</strong>
                  <small>
                    {p.id.slice(0, 5)}…{p.id.slice(-4)}
                  </small>
                </div>
              </button>
              <b title={'$' + p.volume.toLocaleString()}>{usd(p.volume)}</b>
              <Chart p={p} />
            </div>
          ))}
          {rows.length > 5 && (
            <button className="heat-more" onClick={() => expand(!full)}>
              {full ? '收起 ↑' : '查看前 ' + rows.length + ' 名 ↓'}
            </button>
          )}
        </>
      )}
    </article>
  )
}
