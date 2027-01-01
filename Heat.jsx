import React, { useState, useEffect } from 'react'
import { Flame } from 'lucide-react'
import { MarketLine } from './Market.jsx'
import { rank } from './rank.js'
import './heat.css'
export function Heat({ db, errors, busy, Avatar, Chart, open, usd, xPools, combined }) {
  const [source, select] = useState('okx'),
    [full, expand] = useState(5)
  const ok = source === 'okx'
  const live = ok && !errors.okx && db.okx?.rows?.length && Date.now() - db.okx.at < 900000
  const fallback = ok && !live
  const tagged = (db.okx?.rows || []).map(p=>{
    const pool = xPools.find(x=>x.id.toLowerCase()===p.id && !x.directoryTime)
    return {...pool,...p,img:p.img || pool?.img, volume:p.volume1h}
  })
  const rows = live
    ? rank(tagged)
    : rank(source === 'all' ? [...combined,...xPools] : source === 'pump' ? combined : xPools)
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
          {['okx', 'x', 'all', 'pump'].map((k) => (
            <button
              key={k}
              aria-pressed={source === k}
              onClick={() => {
                select(k)
                expand(5)
              }}
            >
              {k === 'okx' ? 'X Layer · OKX' : k === 'pump' ? 'Pump.fun + PumpSwap' : k === 'x' ? 'X Layer · 24h' : '综合 · 24h'}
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
            {pump ? 'Pump.fun 在播与 PumpSwap 交易池' : source === 'all' ? 'X Layer 与 Pump 生态' : 'X Layer 交易池'} · 近 24
            小时成交额排名
          </>
        )}
         · {rows.length} 个项目，同币取最高成交额，热度不代表信誉。
      </p>
      {!live && db.coverage && <p>扩展行情 · GeckoTerminal / DEX Screener · {errors.coverage ? '暂不可用' : <>近 10 分钟获取 {db.coverage.pages} / {db.coverage.total} 组数据{db.coverage.pages < db.coverage.total && '，正在轮换采集'}</>}</p>}
      {!rows.length && errors[fallback ? 'x' : source] ? (
        <p role="alert">行情更新失败，暂不展示旧排名。</p>
      ) : !rows.length ? (
        <p>{busy ? '正在读取行情…' : '当前没有可排名的实时成交数据。'}</p>
      ) : (
        <>
          <Tape key={source} {...{rows,open,usd,Avatar}} hourly={!!live} />
          <div className="heat-line heat-head">
            <span>排名</span>
            <span>项目</span>
            <span>{live ? '1h' : '24h'} 成交额</span>
            <span>行情</span>
          </div>
          {rows.slice(0, full).map((p, i) => (
            <div className="heat-line" key={p.id}>
              <b className={i < 3 ? 'podium' : ''}>{i + 1}</b>
              <button onClick={() => open(live ? { ...p, volume: null } : p)}>
                <Avatar p={p} />
                <div>
                  <strong>{p.symbol}</strong>
                  <MarketLine p={p} />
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
            <button className="heat-more" onClick={() => expand(full >= rows.length ? 5 : full === 5 ? 20 : full+20)}>
              {full >= rows.length ? '收起 ↑' : '查看前 ' + Math.min(rows.length,full === 5 ? 20 : full+20) + ' 名 ↓'}
            </button>
          )}
        </>
      )}
    </article>
  )
}
function Tape({ rows, open, usd, Avatar, hourly }) {
  const ref = React.useRef(null)
  const [paused, pause] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (paused) return
    const el = ref.current
    let last = 0, carry = 0, frame
    function move(t) {
      if (last && !document.hidden && !el.matches(':hover, :focus-within') && el.scrollWidth > el.clientWidth) {
        carry += Math.min(t-last, 60) * .042
        if (carry >= 1) {
          el.scrollLeft += Math.floor(carry)
          carry %= 1
          if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 1) el.scrollLeft = 0
        }
      }
      last = t
      frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(move)
    return () => cancelAnimationFrame(frame)
  }, [paused])
  return <div className="mp-tape">
    <button aria-label={paused ? '播放滚动榜' : '暂停滚动榜'} onClick={()=>pause(!paused)}>
      TOP {Math.min(20,rows.length)} <span>{paused?'▶':'Ⅱ'}</span>
    </button>
    <div ref={ref} onTouchStart={()=>pause(true)} onWheel={e=>{if(e.deltaX) pause(true)}} aria-label="成交额滚动榜">
      {rows.slice(0,20).map((p,i)=><button key={p.id} onClick={()=>open(hourly ? {...p,volume:null} : p)}>
        <b>#{i+1}</b><Avatar p={p} /><strong>{p.symbol}</strong><small>{hourly?'1h':'24h'} {usd(p.volume)}</small>
      </button>)}
    </div>
  </div>
}
