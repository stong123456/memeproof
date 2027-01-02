import React,{useState,useEffect} from 'react'
import {Activity} from 'lucide-react'
import {inspectReceipt,checkFingerprint} from './receipt.js'
import './activity.css'
const short=id=>id.slice(0,6)+'…'+id.slice(-4)
const link=(tx,title)=><a href={'https://www.oklink.com/x-layer/tx/'+tx} target="_blank" rel="noreferrer">{title} ↗</a>
const categories=['全部','集体卖出','发行后快速卖出','回购期间卖出']
export function ActivityBoard({get,verify,Avatar}){
 const [data,set]=useState(),[error,fail]=useState(false),[tag,pick]=useState('全部'),[limit,more]=useState(5)
 useEffect(()=>{
  let stop=false
  async function load(){
   try{
    const receipt=await get('wallets')
    const {snapshot:s,fingerprint}=inspectReceipt(receipt)
    checkFingerprint(fingerprint,import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT||(location.hostname==='memeproof.fun'?'0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9':''))
    if(s.chain!==196||s.section!=='wallets'||s.token!==''||!Array.isArray(s.board))throw Error()
    if(!stop){set({s,receipt});fail(false)}
   }catch{if(!stop)fail(true)}
  }
  load()
  const t=setInterval(load,60000)
  return ()=>{stop=true;clearInterval(t)}
 },[get])
 const s=data?.s,rows=(s?.board||[]).filter(r=>tag==='全部'||r.tags.includes(tag))
 return <article id="activity">
 <div className="row"><h2><Activity/> 开发者资金异动榜</h2>{s&&<button onClick={()=>verify(data.receipt)}>查看签名凭证</button>}</div>
 <p>按发行钱包和接收地址的已核实卖出净额合计排序。接收地址的收入不能归给发行人，时间接近也不能证明串通。</p>
 <div className="heat-switch">{categories.map(t=><button key={t} aria-pressed={tag===t} onClick={()=>{pick(t);more(5)}}>{t}</button>)}</div>
 <details><summary>标签与统计范围</summary>
 <p>集体卖出指同一代币至少 3 个不同卖方地址在相距不超过 60 个区块内卖出。发行后快速卖出指发行后 300 个区块内卖出。回购期间卖出指距离一笔已核实回购不超过 300 个区块，包含回购前后。</p>
 <p>仅统计最近 86,400 个区块内已收录的卖出，最多展示前 40 个项目。历史回填中，筛选保留项目全部卖出额。每笔交易仅计一次。</p></details>
 {error&&<p role="status">本轮数据暂不可用，{s?'保留上次记录。':'稍后重试。'}</p>}
 {!s&&!error&&<p>正在核对资金凭证…</p>}
 {s&&!rows.length&&<p>当前榜单暂无符合该条件的项目。</p>}
 {rows.slice(0,limit).map((r,i)=><div className="ab-item" key={r.mint}>
 <div className="ab-grid">
 <a className="bb-token" href={'/token/xlayer/'+r.mint}><b>{i+1}</b><Avatar p={{id:r.mint,symbol:r.symbol||short(r.mint)}}/><strong>{r.symbol||short(r.mint)}</strong></a>
 <div><small>卖出净额 · OKB</small><b title={r.total}>{Number(r.total).toLocaleString('en-US',{maximumSignificantDigits:6})}</b></div>
 <div><small>卖方地址 / 笔数</small><b>{r.sellers} / {r.sales.length}</b></div>
 <div><small>最近一笔</small>{link(r.sales[0].txid,'#'+r.sales[0].height)}</div>
 </div>
 <div className="ab-labels">{r.tags.map(t=><span key={t}>{t}</span>)}</div>
 <details><summary>核对 {short(r.mint)} 的资金路径</summary>
 {r.sales.map(e=><div className="ab-proof" key={e.txid}>
 <b>{e.type==='allocatedSale'?'发行分配接收方':e.type==='linked'?'转账接收方':e.type==='routed'?'发行钱包经路由':'发行钱包'} · {short(e.seller)}</b>
 <p>{e.net} OKB · {link(e.txid,'卖出 #'+e.height)} · {link(e.launch,'发行 #'+e.born)} {e.path.map(h=><React.Fragment key={h.txid}> · {link(h.txid,h.origin==='allocation'?'分配':'转账')}</React.Fragment>)} {e.buy&&<> · {link(e.buy.txid,'回购 #'+e.buy.height)}</>}</p>
 <small>{e.tags.join(' · ')}</small></div>)}</details>
 </div>)}
 {rows.length>limit&&<button onClick={()=>more(limit+10)}>查看更多 ↓</button>}
 {s&&<small>成交索引 #{s.head} · {s.tracked} 个项目已启动钱包扫描 · {new Date(s.checked).toLocaleString('zh-CN')}</small>}
 </article>
}
