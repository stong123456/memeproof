import React,{useState,useEffect} from 'react'
import {ScanSearch} from 'lucide-react'
import './radar-panel.css'
const num=n=>Number(n).toLocaleString('en-US')
const short=s=>s.slice(0,7)+'…'+s.slice(-5)
const date=t=>t?new Date(t).toLocaleString('zh-CN',{hour12:false}):'等待采样'
export function RadarPanel({get}){
 const [v,set]=useState(),[error,fail]=useState(false),[tab,select]=useState(0)
 useEffect(()=>{
  let stop=false
  const load=()=>get('radar').then(d=>{if(!stop){set(d);fail(false)}}).catch(()=>{if(!stop)fail(true)})
  load()
  const timer=setInterval(load,60000)
  return ()=>{stop=true;clearInterval(timer)}
 },[get])
 const done=v?.total-v?.pending,m=v?.monitor,c=v?.cursors
 return <article id="chain-coverage">
 <div className="row"><h2><ScanSearch/> 数据覆盖率</h2><strong>X Layer · 主网</strong></div>
 {error&&<p role="status">本轮读取失败，{v?'显示上次数据。':'稍后重试。'}</p>}
 {!v&&!error&&<p>正在读取索引记录…</p>}
 {v&&<>
 <div className="cv-grid">{[['自动登记项目',num(v.projects)],['已处理事件',num(done)],['机制核验通过率',done?(100*v.matched/done).toFixed(1)+'%':'—'],['待识别代码指纹',num(v.unknown)]].map(([k,n])=><div key={k}><small>{k}</small><b>{n}</b></div>)}</div>
 <p>自动索引收录 {num(v.total)} 条代币交易记录，{num(v.pending)} 条排队中。已处理记录中，{num(v.matched)} 条核实了回购或转出账目（含建池余量，余量不计入榜单），{num(done-v.matched)} 条证据不足。比例仅针对已处理记录，不代表全链覆盖率。</p>
 <div className="heat-switch">{['机制分布','待识别合约','运行记录'].map((x,i)=><button key={x} aria-pressed={tab===i} onClick={()=>select(i)}>{x}</button>)}</div>
 {tab===0&&<><p>全部历史核验记录 · 同一项目可能涉及多种机制。转入黑洞不等于总供应减少。</p>
 {(v.categories||[]).map(x=><div className="cv-line" key={x.label}><strong>{x.label}</strong><span>{num(x.tokens)} 个项目</span><b>{num(x.n)} 条</b></div>)}</>}
 {tab===1&&<><p>按交易所在区块的代码指纹和资金动作分组，展示出现次数最多的 10 组。相同代码不能证明归属，候选记录不作为履约证明。</p>
 {!v.samples?.length&&<p>暂无待识别样本。</p>}
 {v.samples?.map(x=><details key={x.code_hash+x.category}><summary>{x.category} · {short(x.code_hash)} · {x.n} 条</summary>
 <p>合约 {x.actor}<br/>代码指纹 {x.code_hash}</p>
 <a href={'/token/xlayer/'+x.mint}>查看代币 {short(x.mint)}</a> · <a target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/tx/'+x.txid}>区块 #{x.height} · 原始交易 ↗</a></details>)}</>}
 {tab===2&&<>
 <p>近 24 小时已记录 {m.observed} / 1,440 个分钟样本，独立采集进度前移 {m.advanced} 次。最早样本 {date(m.first)}，采样不等于服务在线。</p>
 <p>独立采集 #{m.edge??'—'} · 最近写入 {date(m.last)}<br/>协议索引 #{Number(c.protocolBack)+1} 至 #{c.protocolLive}<br/>轮换项目历史回填 #{Number(c.history)+1} 至 #{c.origin}，观测期内回填 {num(m.back)} 个区块。各项目实际覆盖范围不同。</p>
 </>}
 <small>汇总于 {date(v.at_time)} · 本地时间 · 每分钟刷新</small></>}
 </article>
}
