import React, { useState, useEffect } from 'react'
import { Flame } from 'lucide-react'
import { rank } from './rank.js'
import './heat.css'
export function Heat({ db, errors, busy, Avatar, Chart, open, usd }) {
  const [source, select] = useState('pump'),
    [full, expand] = useState(false)
  const rows = rank(db[source] || [])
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
          {['pump', 'x'].map((k) => (
            <button
              key={k}
              aria-pressed={source === k}
              onClick={() => {
                select(k)
                expand(false)
              }}
            >
              {k === 'pump' ? 'Pump.fun' : 'X Layer'}
            </button>
          ))}
        </div>
      </div>
      <p>
        {pump ? 'Pump.fun 在播样本 · 按代币' : 'GeckoTerminal 活跃池样本 · 同币取最高成交池，按池'}近 24
        小时成交额排名。热度不代表信誉。
      </p>
      {errors[source] ? (
        <p role="alert">行情更新失败，暂不展示旧排名。</p>
      ) : !rows.length ? (
        <p>{busy ? '正在读取行情…' : '当前没有可排名的实时成交数据。'}</p>
      ) : (
        <>
          <div className="heat-line heat-head">
            <span>排名</span>
            <span>项目</span>
            <span>24h 成交额</span>
            <span>行情</span>
          </div>
          {rows.slice(0, full ? 10 : 5).map((p, i) => (
            <div className="heat-line" key={p.id}>
              <b className={i < 3 ? 'podium' : ''}>{i + 1}</b>
              <button onClick={() => open(p)}>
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
