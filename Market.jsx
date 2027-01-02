import {L} from './locale.js'
import React,{useState,useEffect,useRef} from 'react'
const cache = new Map(), queue = []
let active=0
function drain(){
  if(active>=3 || !queue.length)return
  active++
  const {id,done}=queue.shift()
  fetch('/api/market?q='+encodeURIComponent(id),{signal:AbortSignal.timeout(7500)})
    .then(r=>r.ok?r.json():{}).catch(()=>({})).then(done).finally(()=>{active--;drain()})
}
function request(id,priority){
  const prev=cache.get(id)
  if(prev?.until>Date.now())return prev.task
  const task=new Promise(done=>{queue[priority?'unshift':'push']({id,done});drain()})
  if(cache.size>400)cache.delete(cache.keys().next().value)
  cache.set(id,{until:Date.now()+60000,task})
  return task
}
export function useMarket(id,enabled=true,priority=false){
  const ref=useRef(null), [data,set]=useState(null)
  useEffect(()=>{
    if(!enabled || !id || !ref.current)return
    let stopped=false, visible=false
    const load=()=>{if(visible && !document.hidden)request(id,priority).then(q=>{if(!stopped)set({id,q})})}
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;load()})
    observer.observe(ref.current)
    const timer=setInterval(load,65000)
    document.addEventListener('visibilitychange',load)
    return ()=>{stopped=true;observer.disconnect();clearInterval(timer);document.removeEventListener('visibilitychange',load)}
  },[id,enabled,priority])
  return [ref,enabled && id && data && data.id===id ? data.q : null]
}
const price=n=> n==null?'—':'$'+Number(n).toLocaleString('en',{maximumSignificantDigits:5})
function Move({n}){
  return <span className={n>0?'mp-up':n<0?'mp-down':''}>{n==null?'—':(n>0?'+':'')+n.toFixed(2)+'%'}</span>
}
export function MarketLine({p}){
  const [ref,q]=useMarket(p.id)
  return <span ref={ref} className="mp-mini">{price(q?.price??p.price)} {q?.changes?.[3]!=null && <> · 24h <Move n={q.changes[3]}/></>}</span>
}
export function MarketPanel({p,usd}){
  const [ref,q]=useMarket(p.id,true,true)
  const hasPool=p.poolLiquidity!=null||p.buys!=null||p.sells!=null
  const clock=n=>new Date(n).toLocaleString('zh-CN',{hour12:false})
  return <section className="mp-depth" ref={ref}>
    <b>{L("现价 ","Price ")}{price(q?.price??p.price)}</b>
    {q?.at ? <>
      <div className="mp-periods">{['5 分钟','1 小时','4 小时','24 小时'].map((label,i)=><div key={label}>{label}<br/><Move n={q.changes[i]}/></div>)}</div>
      <div className="mp-facts"><span>{L("流动性 ","Liquidity ")}<b>{usd(q.liquidity)}</b></span><span>{L("持有人 ","Holders ")}<b>{q.holders?.toLocaleString()??'—'}</b></span>
      <span>{L("市值 ","MCap ")}<b>{usd(q.cap)}</b></span><span>{L("24h 成交额 ","24h vol. ")}<b>{usd(q.volume)}</b></span></div>
      <small>{L("OKX · 按合约地址查询 · ","OKX · Address match · ")}{clock(q.at)}</small>
    </> : <small>{q?'OKX 行情暂缺，现价以列表数据为准':'正在核对 OKX 行情…'}</small>}
    {hasPool && <div className="mp-pool">
      <b>{L("当前交易池 · 24h","Pool · 24h")}</b>
      <div className="mp-facts"><span>{L("买入 ","Buys ")}{p.buys??'—'} 笔</span><span>{L("卖出 ","Sells ")}{p.sells??'—'} 笔</span><span>{L("池流动性 ","Liquidity ")}{usd(p.poolLiquidity)}</span><span>{L("池成交额 ","Volume ")}{usd(p.poolVolume)}</span></div>
      {p.created!=null&&<small>{L("建池时间 ","Pool created ")}{clock(p.created)}</small>}
      <small>{p.dex?'DEX Screener':'GeckoTerminal'} · {clock(p.sampled)}{L(" · 仅此池"," · This pool only")}</small>
    </div>}
  </section>
}
