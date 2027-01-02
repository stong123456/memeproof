import {L} from './locale.js'
import React,{useEffect,useState} from 'react'
import {reputation} from './reputation.js'
import './detail.css'
const fmt=n=>Number(n).toLocaleString('en',{maximumSignificantDigits:5})
export function ChartPanel({id}){
 const [period,choose]=useState('hour'),[data,set]=useState(null),[hover,point]=useState(null),[retry,again]=useState(0)
 useEffect(()=>{
   let stopped=false
   const load=()=>fetch('/api/candles?q='+encodeURIComponent(id+':'+period),{signal:AbortSignal.timeout(22000)})
    .then(r=>r.ok?r.json():null).then(v=>{if(!stopped)set(old=>v?.bars?.length?v:old?.bars?.length&&Date.now()-old.at<86400000?{...old,stale:true}:{bars:[]})})
    .catch(()=>{if(!stopped)set(old=>old?.bars?.length&&Date.now()-old.at<86400000?{...old,stale:true}:{bars:[]})})
   load()
   const timer=setInterval(()=>{if(!document.hidden)load()},period==='hour'?245000:905000)
   return ()=>{stopped=true;clearInterval(timer)}
 },[id,period,retry])
 const rows=data?.bars||[], max=Math.max(...rows.map(r=>r[2])), min=Math.min(...rows.map(r=>r[3]))
 const peak=Math.max(1,...rows.map(r=>r[5])), step=600/Math.max(12,rows.length)
 const y=n=>max===min?100:12+174*(max-n)/(max-min)
 const index=Math.min(hover??rows.length-1,rows.length-1), current=rows[index]
 return <section className="mini-chart">
 <div className="row"><b>{L("Mini K 线 · USD","Chart · USD")}</b>{['hour','day'].map(k=><button key={k} aria-pressed={k===period} onClick={()=>{if(k!==period){point(null);set(null);choose(k)}}}>{k==='hour'?L("1 小时","1h"):L("1 天","1d")}</button>)}</div>
 {!current?<p>{data?'暂无可核对的交易池 K 线。':'正在核对交易池与代币地址…'}{data&&<button onClick={()=>{set(null);again(retry+1)}}>{L("重试","Retry")}</button>}</p>:<>
 <small>{data.stale?'上游暂不可用 · 历史缓存':'行情采集'} · {new Date(data.at).toLocaleString('zh-CN')}</small>
 {data.sampled&&<small>OKX 现价采样 · 非逐笔行情，仅含有采样的时段，无成交量。</small>}
 <p>{new Date(current[0]*1000).toLocaleString('zh-CN')}{!data.sampled&&' · 成交额 $'+fmt(current[5])}</p>
 <div className="ohlc">{['开','高','低','收'].map((s,i)=><span key={s}>{s} {fmt(current[i+1])}</span>)}</div>
 <svg role="img" aria-label="美元价格蜡烛图及成交额" viewBox="0 0 600 250" onPointerLeave={()=>point(null)} onPointerMove={e=>{const rect=e.currentTarget.getBoundingClientRect();point(Math.max(0,Math.floor((e.clientX-rect.left)*600/rect.width/step)))}}>
 {[12,70,128,186,244].map(v=><path key={v} stroke="#e2ddd2" d={'M0 '+v+'h600'}/>)}
 {rows.map(([t,o,h,l,c,v],i)=>{
  const x=(i+.5)*step,color=c>=o?'#008761':'#d8463b'
  return <g key={t} stroke={color} fill={color}>
  {i===index&&<rect x={x-step/2} width={step} height="244" fill="#ffe026" stroke="none" opacity=".25"/>}
  <path d={'M'+x+' '+y(h)+'V'+y(l)} strokeWidth="1.7"/>
  <rect x={x-step*.31} width={step*.62} y={y(Math.max(o,c))} height={Math.max(1,Math.abs(y(o)-y(c)))}/>
  <rect x={x-step*.31} width={step*.62} y={244-40*v/peak} height={40*v/peak} opacity=".48" stroke="none"/>
  </g>})}</svg>
 <small>低 ${fmt(min)} · 高 ${fmt(max)} · {rows.length} 根 · 最新一根可能未收盘</small>
 {!data.sampled&&<a href={'https://www.geckoterminal.com/'+data.network+'/pools/'+data.pool} target="_blank" rel="noreferrer">GeckoTerminal · 池 {data.pool.slice(0,7)}…{data.pool.slice(-5)} ↗</a>}
 </>}
 </section>
}
export function Reputation({quote,claims,proof,id}){
 const r=reputation(quote,claims)
 return <section className="mp-rep">
 <div className="row"><b>{L("项目信誉评分","Evidence score")}</b><strong>{r.score==null?(r.observedScore==null?(r.transferScore==null?L("总分待核实","Score unavailable"):'转入对账 '+r.transferScore+' / 100'):'机制综合 '+r.observedScore+' / 100'):r.score+' / 100'}</strong></div>
 {r.transferSamples>0&&<div className="mp-observed"><b>转入黑洞 · 对账覆盖分 {r.transferScore??'—'} / 100</b><p>{r.transferSamples} 笔样本中有 {r.balanced} 笔与交易池储备、合约账本或钱包兑换记录相符。至少 3 笔后按对账成功占比计分。此分只反映样本证据覆盖，不计作回购或承诺履约。</p></div>}
 {r.samples>0&&<div className="mp-observed"><b>回购资金核对</b><p>已核实 {r.samples} 笔回购转黑洞，{r.matched} 笔当次费用分配与回购支出完全一致，{r.carried} 笔由早期留存补足，{r.ledger} 笔核对了合约账本或路由领取额，其余 {r.samples-r.matched-r.carried-r.ledger} 笔未核实全部资金来源。机制分 {r.mechanism??'—'}。</p><details><summary>如何计算？</summary><p>最近最多 12 笔匹配链路的样本，至少 3 笔。机制分由已核实的兑换与转黑洞链路占 50 分，当次分配、留存、合约账本或路由领取金额对账成功的比例占 50 分。机制综合分由机制分 60% 和市场结构 40% 组成。未覆盖所有收费交易，不能据此判断承诺兑现率或总供应减少。</p></details></div>}
 <div className="score-pair"><b>市场结构 <em>{r.structure??'—'}</em> / 100</b><b>承诺履约 <em>{r.delivery??'—'}</em> / 100</b></div>
 {r.factors.map(([name,value,max,tip])=><div className="factor" key={name}><span>{name}</span><meter min="0" max={max} value={value??0}/><span>{value??'—'} / {max}</span><small>{tip}</small></div>)}
 <div className="mp-observed">
 {proof?.height ? <a href={'https://www.oklink.com/x-layer/address/'+id} target="_blank" rel="noreferrer">X Layer #{proof.height} · 已读取合约代码 {proof.size} 字节 ↗</a> :
 proof?.slot ? <a target="_blank" rel="noreferrer" href={'https://solscan.io/token/'+id}>Solana #{proof.slot} · 增发权限{proof.mint===null?'已撤销':'保留'} · 冻结权限{proof.freeze===null?'已撤销':'保留'} ↗</a> :
 proof===false?'主网暂未返回可核实记录':'正在核对主网…'}
 {claims.length>0&&<p>已验签记录 {claims.length} 条，其中 {claims.filter(c=>c.status==='状态已核实').length} 条已核实当前状态。状态核实不等于按期履约。</p>}
 </div>
 <p>可判定履约 {r.count} 条 · {r.count<3?'至少 3 条才计算承诺履约总分。机制分独立计算。未核实不算违约。':'仅统计已判定的独立承诺。'}</p>
 <p>{quote?.top10>=50?'前十地址持有过半，建议核对池子、销毁地址和大户身份。':quote?.liquidity!=null && quote.liquidity<10000?'流动性不足 1 万美元，成交价格可能大幅偏离报价。':'市场结构只反映持仓和流动性，不能证明项目方守信。'}</p>
 <details><summary>评分依据与局限</summary><p>承诺履约总分 = 履约 60% + 市场结构 40%。按期、逾期、未达标分别按 100、50、0 计分，仅使用已验签声明。X Layer 仅按明确期限的链上状态条件判定，同一条件和截止时刻只计一次。签名只证明记录完整。</p>
 <p>OKX 前十地址以外持仓比例 × 40，流动性和持有人各按 log(1+实际值) / log(1+封顶值) × 30，分项取整。大户可能包含交易池，地址数不等于人数。实验性指标，不代表安全或投资建议。</p></details>
 </section>
}
