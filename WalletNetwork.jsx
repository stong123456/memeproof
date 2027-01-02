import {pin,feedPin} from './client-pin.js'
import React,{useState,useEffect,useRef,useMemo} from 'react'
import {CashTimeline} from './CashTimeline.jsx'
import {Bell,Network} from 'lucide-react'
import {inspectReceipt,checkFingerprint} from './receipt.js'
import './wallet-network.css'
const empty=[]
const short=a=>a.slice(0,6)+'…'+a.slice(-4)
const labels={allocation:'发行时指定分配',allocatedSale:'发行分配后卖出',routed:'发行钱包经路由卖出',direct:'发行钱包直接卖出',transfer:'发行钱包转出',linked:'接收地址随后卖出'}
const title=e=>e.type==='transfer'&&e.path.length===2?'接收地址再次转出':labels[e.type]
const eventKey=e=>[e.mint,e.type,e.txid,e.idx].join(':')
const tx=(id,text)=><a target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/tx/'+id}>{text} ↗</a>
const addr=id=><a title={id} target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/address/'+id}>{short(id)}</a>
function read(key){try{return JSON.parse(localStorage.getItem(key))||[]}catch{return []}}
export function WalletNetwork({id='',get,saved=[],active=true,nav,verify,wallet}){
 const [data,set]=useState(),[error,fail]=useState(false),[only,filter]=useState(false)
 const key='mp-wallet-events-v1-'+(wallet||'guest')
 const [seen,mark]=useState(()=>{
  const data=read(key)
  return Array.isArray(data)?data.filter(k=>typeof k==='string').slice(0,500):[]
 }),prev=useRef(null)
 const watch=useMemo(()=>new Set(saved.map(p=>p.id.toLowerCase())),[saved])
 useEffect(()=>{
  let stop=false,pending=false
  async function load(){
   if(pending)return
   pending=true
   try{
    const receipt=await get('wallets'+(id?'?q='+id:''))
    const {snapshot:s,fingerprint}=inspectReceipt(receipt)
    checkFingerprint(fingerprint,id?pin:feedPin)
    if(s.section!=='wallets'||s.chain!==196||s.token!==id.toLowerCase()||!Array.isArray(s.events))throw Error()
    if(!stop){set({s,receipt});fail(false)}
   }catch{if(!stop)fail(true)}finally{pending=false}
  }
  load()
  const timer=setInterval(load,30000)
  return ()=>{stop=true;clearInterval(timer)}
 },[id,get])
 const s=data?.s,all=s?.events||empty,mine=useMemo(()=>all.filter(e=>watch.has(e.mint)),[all,watch]),events=only?mine:all
 const unread=mine.filter(e=>!seen.includes(eventKey(e)))
 useEffect(()=>{
  if(!s||id)return
  const fresh=mine.filter(e=>prev.current&&!prev.current.has(eventKey(e))&&!seen.includes(eventKey(e)))
  prev.current=new Set(all.map(eventKey))
  if(fresh.length&&read('mp-wallet-notify')===true&&window.Notification?.permission==='granted'){
   try{new Notification('MemeProof · '+title(fresh[0]),{body:short(fresh[0].mint)+' · #'+fresh[0].height,tag:'mp-wallet-alert'})}catch{note('浏览器通知发送失败，仍可查看站内提醒。')}
  }
 },[s,id,mine,all,seen])
 const [enabled,enable]=useState(()=>read('mp-wallet-notify')===true&&window.Notification?.permission==='granted'),[message,note]=useState('')
 async function toggle(){
  try{
   if(!enabled&&(!window.Notification||await Notification.requestPermission()!=='granted'))return note('当前浏览器未允许通知，站内提醒仍可使用。')
   localStorage.setItem('mp-wallet-notify',JSON.stringify(!enabled));enable(!enabled);note('')
  }catch{note('当前浏览器不支持桌面通知。')}
 }
 if(!active)return unread.length?<button className="mp-notice" onClick={()=>nav('我的关注')}>资金异动 · {unread.length} 条关注提醒 →</button>:null
 return <article className="wn" id={id?'wallet-network':'wallet-alerts'}>
 <h3>{id?<><Network size={19}/> 开发者关联钱包网络</>:<><Bell size={19}/> 资金异动提醒</>}</h3>
 {error&&<p role="status">刷新失败，{s?'保留上一份凭证。':'稍后自动重试。'}</p>}
 {!id&&<><div className="heat-switch"><button aria-pressed={!only} onClick={()=>filter(false)}>全部异动</button><button aria-pressed={only} onClick={()=>filter(true)}>我的关注 · {unread.length} 未读</button></div>
 <p>页面打开时每 30 秒检查一次，链上数据需等待 12 个区块确认及后台扫描。浏览器通知仅针对关注项目。</p>
 <div className="wn-actions"><button onClick={toggle}>{enabled?'关闭浏览器通知':'开启浏览器通知'}</button>
 {!!unread.length&&<button onClick={()=>{const next=[...new Set([...mine.map(eventKey),...seen])].slice(0,500);mark(next);try{localStorage.setItem(key,JSON.stringify(next))}catch{note('本机无法保存已读状态。')}}}>关注提醒全部已读</button>}</div>{message&&<p>{message}</p>}</>}
 {!s&&!error&&<p>正在核对地址路径…</p>}
 {s&&<>
 {id&&(s.role?.issuer?<p>发行钱包 {addr(s.role.issuer)} · {tx(s.role.launch_tx,'发行凭证')}<br/>{s.role.hi?'转账扫描（直接卖出另取成交索引）#'+Math.max(Number(s.role.lo),Number(s.role.hi)-86400)+'–'+s.role.hi:'等待首次转账扫描'}</p>:<p>暂未核实发行钱包，无法判断关联卖出。</p>)}
 {id&&<CashTimeline events={all} buys={s.buys}/>}
 {s.role?.attribution==='batch'&&<p>发行事件和交易发起人一致。发行分配由池子直接转给指定接收人，不属于发行钱包直接转账。</p>}
 <p>最多追踪两次转账。接收地址可能是个人、合约或服务商。资金往来无法证明同一人控制，也无法证明卖出的是此前收到的那批代币。</p>
 {!events.length&&(!id||s.role?.hi)&&<p>{only?'最近异动中暂无关注项目。':'已扫描范围内暂未匹配到路径。'}</p>}
 {events.map(e=><details key={eventKey(e)}>
 <summary><b>{title(e)}</b>{!id&&unread.includes(e)&&' · 未读'} {e.net&&Number(e.net).toPrecision(5)+' OKB'} · #{e.height} {!id&&short(e.mint)}</summary>
 <div className="wn-flow">{addr(e.issuer)}{e.via&&<> → 中转合约 {addr(e.via)}</>}{e.path.map(h=><React.Fragment key={h.txid}><span>{h.origin==='allocation'?'指定池子分配 →':'→'}</span>{addr(h.dst)}</React.Fragment>)}{e.net&&<strong>→ 卖出</strong>}</div>
 {e.path.map(h=><p key={h.txid}>{tx(h.txid,(h.origin==='allocation'?'分配 #':'转账 #')+h.height)} · {h.qty} 最小单位</p>)}
 {e.net&&<p>{tx(e.txid,'卖出凭证')} · 净兑换 {e.net} OKB</p>}
 <p>{tx(e.launch,'发行记录')} · <a href={'/token/xlayer/'+e.mint}>查看代币 {short(e.mint)}</a></p></details>)}
 <small>最近 {events.length} 条 · {new Date(s.checked).toLocaleString('zh-CN')} · {id?'最多 60 条':'最多 150 条'}</small>
 <button onClick={()=>verify(data.receipt)}>查看资金路径签名凭证</button></>}
 </article>
}
