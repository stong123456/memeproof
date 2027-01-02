import React,{useEffect,useState} from 'react'
import {Flame} from 'lucide-react'
import './buybacks.css'
const fmt=v=>Number(v).toLocaleString('en-US',{maximumSignificantDigits:7})
const when=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
function Link({tx}){return <a href={'https://www.oklink.com/x-layer/tx/'+tx.txid} target="_blank" rel="noreferrer">#{tx.block} ↗</a>}
export function Buybacks({Avatar,get}){
 const [limits,more]=useState({})
 const [period,select]=useState('24h')
 const [buy,tab]=useState(true),[feed,set]=useState(),[failed,fail]=useState(false)
 useEffect(()=>{
  let stop=false
  const load=()=>get('buybacks?q='+period).then(v=>{if(!stop){set(v);fail(false)}}).catch(()=>{if(!stop)fail(true)})
  load()
  const t=setInterval(load,90000)
  return ()=>{stop=true;clearInterval(t)}
 },[get,period])
 const rows=feed?.period===period?feed.rows.filter(r=>r.buy===buy):[]
 return <article id="buybacks">
  <div className="row"><h2><Flame fill="#ff854a"/> 回购销毁榜</h2>
  <div className="heat-switch">{['回购并销毁','仅转入黑洞'].map((title,i)=><button key={title} aria-pressed={buy===(i===0)} onClick={()=>tab(!i)}>{title}</button>)}</div></div>
  <div className="heat-switch bb-period">{Object.entries({'24h':'24 小时','7d':'7 天','30d':'30 天',all:'历史累计'}).map(([key,label])=><button key={key} aria-pressed={period===key} onClick={()=>{if(period!==key){set(null);fail(false);select(key)}}}>{label}</button>)}</div>
  <p>X Layer · {buy?'按已核实回购支出排名':'按最近交易排序，未证实项目方回购'} · 按交易时间汇总已核验记录，历史回填中，未覆盖全链。销毁数量指转入 0x…dead 的代币，不代表总供应减少。</p>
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
    {p.rows.slice(0,limits[p.id]||15).map(r=><div className="bb-proof" key={r.txid}><Link tx={r}/>{r.launch&&<a href={"https://www.oklink.com/x-layer/tx/"+r.launch} target="_blank" rel="noreferrer">发行 ↗</a>}{r.feeTx&&<a href={"https://www.oklink.com/x-layer/tx/"+r.feeTx} target="_blank" rel="noreferrer">领费 ↗</a>}<span>{new Date(r.at).toLocaleString('zh-CN',{hour12:false})}</span><span>{r.paid?r.paid+' OKB → ':r.walletPaid?'钱包支付 '+r.walletPaid+' OKB → ':''}{r.amount} 枚</span></div>)}{p.rows.length>(limits[p.id]||15)&&<button onClick={()=>more({...limits,[p.id]:(limits[p.id]||15)+30})}>查看更多交易</button>}</details>
   </div>
  })}
  {feed?.scan?.history&&<small>历史扫描至 #{feed.scan.history+1} · 最新扫描 #{feed.scan.recent||feed.scan.origin} · 项目随榜单轮换，区块范围不等于单个项目全覆盖。</small>}
  {feed&&<small>{rows.length>0&&<>最早收录交易 {new Date(Math.min(...rows.map(p=>p.rows.at(-1).at))).toLocaleDateString("zh-CN")} · </>}汇总于 {when(feed.at)} · 本地时间 · 展开查看精确金额</small>}
 </article>
}
