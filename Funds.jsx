import React,{useState,useEffect} from 'react'
import {WalletCards} from 'lucide-react'
import {inspectReceipt,checkFingerprint} from './receipt.js'
const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
const num=v=>v==null?'待核实':Number(v).toLocaleString('en-US',{maximumSignificantDigits:7})+' OKB'
const link=(tx,title)=><a href={'https://www.oklink.com/x-layer/tx/'+tx} target="_blank" rel="noreferrer">{title} ↗</a>
function Address({id}){return <a href={'https://www.oklink.com/x-layer/address/'+id} target="_blank" rel="noreferrer">{id.slice(0,8)}…{id.slice(-6)} ↗</a>}
export function Funds({id,get,verify}){
 const [data,set]=useState(),[error,fail]=useState(false)
 useEffect(()=>{
  let stop=false
  async function load(){
   try{
    const receipt=await get('funds?q='+id)
    const {snapshot:s,fingerprint}=inspectReceipt(receipt)
    checkFingerprint(fingerprint,import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT||(location.hostname==='memeproof.fun'?'0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9':''))
    if(s.section!=='funds'||s.chain!==196||s.token!==id.toLowerCase())throw Error()
    if(!stop){set({s,receipt});fail(false)}
   }catch{if(!stop)fail(true)}
  }
  load()
  const t=setInterval(load,90000)
  return ()=>{stop=true;clearInterval(t)}
 },[id,get])
 const s=data?.s,o=s?.overlap
 return <section className="audit" id="funds" style={{overflowWrap:'anywhere'}}>
 <h3><WalletCards size={19}/> 开发者资金追踪</h3>
 {error&&<p>资金凭证读取失败，{s?'保留上次快照。':'稍后自动重试。'}</p>}
 {!s&&!error&&<p>正在核对发行记录和资金流…</p>}
 {s&&<>
 <div className="finding" style={{background:o?'#ffe4d3':'#eee9ff'}}>
 <b>{o?'回购附近出现发行钱包卖出':!s.issuer?'发行钱包归属待核实':!s.buys?'观测区间暂无已核实回购':s.uncertain?'存在待核实的卖出线索':'未发现相隔 300 个区块以内的回购和发行钱包卖出'}</b>
 {o&&<p>{link(o.buy,'回购 #'+o.buyBlock)} · {link(o.sell,'卖出 #'+o.sellBlock)} · 相距 {o.gap} 个区块。时间接近不能证明操纵意图。</p>}
 {s.issuer&&<p>发行钱包 <Address id={s.issuer}/> · {link(s.launch,'发行记录')}<br/>确认卖出 {s.sales} 笔，兑换净额 {num(s.proceeds)}，另有 {s.uncertain} 条待核实。钱包余额 {num(s.issuerBalance)}。</p>}
 <p>仅跟踪可由发行交易确认的钱包及两套已接入的 Xeno 交易合约。普通转账、其他钱包和场外交易不计入卖出。</p></div>
 <h3>项目资金健康度</h3>
 <div className="cv-grid">{[['协议手续费',s.fees],['发行钱包领费',s.claimed],['回购支出',s.paid],['可查地址余额',s.reserve]].map(([k,v])=><div key={k} title={v??''}><small>{k}</small><b style={{fontSize:15}}>{num(v)}</b></div>)}</div>
 {s.routed&&<p>已核实 {s.allocated} 笔回购分配款，共 {num(s.routed)}。分配款可能来自此前累积的费用。</p>}
 <p>{s.trades} 笔成交 · {s.buys} 笔回购 · 历史已收录回购支出 {num(s.archived)}</p>
 <p>{s.wallet&&<>{s.source} <Address id={s.wallet}/> · 区块 #{s.end}<br/></>}协议手续费包含其他参与方分成。地址余额可能混用，不等于项目全部储备，领费与回购也可能跨期。</p>
 {s.ix&&<p>IXG 扩展区间 #{s.ix.start}–{s.ix.end} · 发行钱包领费 {num(s.ix.claimed)}，回购 {num(s.ix.paid)}。</p>}
 <details><summary>查看资金流水与核验范围</summary>
 {Object.entries({sale:'发行钱包卖出',claimed:'领费',buy:'回购',unconfirmed:'待核实'}).map(([k,label])=>s.evidence[k].map(e=><p key={k+e.txid}>{label} · {link(e.txid,'#'+e.height)} {e.amount&&e.amount+' OKB'}</p>))}
 <p>每类最多展示最近 5 笔。仅汇总已收录的主网事件。历史回填中，未收录不等于没有发生。</p>
 <button onClick={()=>verify(data.receipt)}>查看 ML-DSA-65 资金凭证</button></details>
 <p>#{s.start}–{s.end} · {date(s.from)} 至 {date(s.to)} · 本地时间</p>
 </>}
 </section>
}
