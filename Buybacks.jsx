import React,{useEffect,useState} from 'react'
import {Flame} from 'lucide-react'
import './buybacks.css'
const fmt=v=>Number(v).toLocaleString('en-US',{maximumSignificantDigits:7})
const when=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
function Link({tx}){return <a href={'https://www.oklink.com/x-layer/tx/'+tx.txid} target="_blank" rel="noreferrer">#{tx.block} ↗</a>}
export function Buybacks({Avatar,get}){
 const [buy,tab]=useState(true),[feed,set]=useState(),[failed,fail]=useState(false)
 useEffect(()=>{
  let stop=false
  const load=()=>get('buybacks').then(v=>{if(!stop){set(v);fail(false)}}).catch(()=>{if(!stop)fail(true)})
  load()
  const t=setInterval(load,90000)
  return ()=>{stop=true;clearInterval(t)}
 },[get])
 const rows=feed?.rows?.filter(r=>r.buy===buy)||[]
 return <article id="buybacks">
  <div className="row"><h2><Flame fill="#ff854a"/> 回购销毁榜</h2>
  <div className="heat-switch">{['回购并销毁','仅转入黑洞'].map((title,i)=><button key={title} aria-pressed={buy===(i===0)} onClick={()=>tab(!i)}>{title}</button>)}</div></div>
  <p>X Layer · {buy?'按已核实回购支出排名':'按最近交易排序，未证实项目方回购'} · 每个项目最近收录的最多 12 笔机制样本。销毁数量指转入 0x…dead 的代币，不代表总供应减少。</p>
  {failed&&<p role="status">本轮更新失败，{feed?'保留上次数据。':'稍后自动重试。'}</p>}
  {!failed&&!rows.length&&<p>{feed?'暂无符合条件的交易。':'正在读取交易凭证…'}</p>}
  {rows.map((p,i)=>{
   const last=p.rows[0]
   return <div className="bb-item" key={p.id+buy}>
    <div className="bb-grid">
     <a className="bb-token" href={'/token/xlayer/'+p.id}><b>{i+1}</b><Avatar p={p}/><strong>{p.symbol}</strong></a>
     {buy&&<div><small>回购金额</small><b title={p.paid}>{fmt(p.paid)} OKB</b></div>}
     <div><small>销毁数量 · 枚</small><b title={p.amount}>{fmt(p.amount)}</b></div>
     <div><small>最近交易 · {when(last.at)}</small><Link tx={last}/></div>
    </div>
    <details><summary>{p.rows.length} 笔链上凭证 · {last.kind}</summary>
    {p.rows.map(r=><div className="bb-proof" key={r.txid}><Link tx={r}/><span>{new Date(r.at).toLocaleString('zh-CN',{hour12:false})}</span><span>{r.paid?r.paid+' OKB → ':r.walletPaid?'钱包支付 '+r.walletPaid+' OKB → ':''}{r.amount} 枚</span></div>)}</details>
   </div>
  })}
  {feed&&<small>汇总于 {when(feed.at)} · 本地时间 · 展开查看精确金额</small>}
 </article>
}
