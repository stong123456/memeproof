import React,{useState} from 'react'
import {formatUnits,parseUnits} from 'ethers'
const amount=v=>Number(v).toLocaleString('en-US',{maximumSignificantDigits:6})
const total=rows=>formatUnits(rows.reduce((s,e)=>s+parseUnits(e.value,18),0n),18)
export function CashTimeline({buys=[],events}){
 const [filter,pick]=useState('全部'),[max,more]=useState(8)
 const rows=[...buys.map(b=>({...b,value:b.amount,group:'回购',label:'回购支出'})),...events.filter(e=>e.net).map(e=>({...e,value:e.net,group:['linked','allocatedSale'].includes(e.type)?'接收地址':'发行钱包',label:({direct:'发行钱包卖出',routed:'经路由卖出',allocatedSale:'发行分配后卖出',linked:'转账后卖出'})[e.type]}))].sort((a,b)=>b.height-a.height)
 const groups=['回购','发行钱包','接收地址']
 const visible=filter==='全部'?rows:rows.filter(r=>r.group===filter)
 const peak=Math.max(...rows.map(r=>Number(r.value)),1e-18)
 return <section className="cash-track">
 <h3>回购与卖出时间轴</h3>
 <p>按区块从新到旧排列 · 单位 OKB。金额分别统计，不相抵扣。最多比较最近 100 条已记录金额的回购与最近 60 条钱包动态。</p>
 <div className="cash-totals">{groups.map(g=>{
 const list=rows.filter(e=>e.group===g),v=total(list)
 return <div key={g} title={v}><small>{g}{g==='回购'?'支出':'卖出'}</small><strong>{list.length?amount(v):'—'}</strong></div>
 })}</div>
 <div className="heat-switch">{['全部',...groups].map(g=><button key={g} aria-pressed={filter===g} onClick={()=>{pick(g);more(8)}}>{g}</button>)}</div>
 {!visible.length&&<p>当前记录中没有对应交易。</p>}
 {visible.slice(0,max).map(e=>{
 const close=e.net&&buys.some(b=>Math.abs(b.height-e.height)<=300)
 return <div className="cash-event" key={e.txid+e.group}>
 <a href={'https://www.oklink.com/x-layer/tx/'+e.txid} target="_blank" rel="noreferrer">#{e.height} ↗</a>
 <span>{e.label}{close&&<em>距回购 ≤ 300 区块</em>}</span>
 <b title={e.value}>{amount(e.value)}</b>
 <div className={'cash-bar '+(e.net?'sell':'')}><i style={{width:Math.max(1,100*Number(e.value)/peak)+'%'}}/></div>
 </div>
 })}
 {visible.length>max&&<button onClick={()=>more(max+16)}>查看更多交易</button>}
 <p>接收地址的卖出净额按整笔兑换计算，不能归为发行人收入。相近区块仅表示时间接近。</p>
 </section>
}
