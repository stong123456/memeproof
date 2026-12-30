import {Background} from './Background.jsx'
import Evidence from './Evidence.jsx'
import React,{useState as state,useEffect as effect} from 'react'
import {createRoot} from 'react-dom/client'
import {Star,Search,ArrowRight,Copy,ExternalLink,RefreshCw,X,Check,Blocks,ChevronRight,Share2,BookmarkPlus} from 'lucide-react'
import './style.css'
const short=id=>id.slice(0,5)+'…'+id.slice(-5)
const usd=n=>n==null?'—':'$'+Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(n)
const time=t=>t?new Date(t).toLocaleString('zh-CN',{hour12:false}):'—'
const safe=u=>/^https:\/\//i.test(u||'')
async function get(p){let r=await fetch('/api/'+p);let a=await r.json();if(!r.ok)throw Error(a.error);return a}
function local(k,d){const [a,set]=state(()=>JSON.parse(localStorage.getItem('mp:'+k)||'null')??d);return [a,v=>{localStorage.setItem('mp:'+k,JSON.stringify(v));set(v)}]}
function Avatar({p}){
 const [bad,set]=state(false)
 return <span className="avatar">{!bad&&/^https:\/\/(ipfs.io|cdn.dexscreener.com)\//.test(p.img)?<img loading="lazy" referrerPolicy="no-referrer" src={p.img} onError={()=>set(true)}/>:p.symbol?.slice(0,2)}</span>
}
function Proof({id}){
 const [r,set]=state(null)
 effect(()=>{get('proof?q='+encodeURIComponent(id)).then(set).catch(()=>set(false))},[id])
 return <div className="proof"><b>链上核对</b>
 {!r?<p>{r===null?'正在读取主网…':'节点暂未返回可核实的记录。'}</p>:r.height?<p>X Layer 区块 #{r.height} · 已读取合约代码 {r.size} 字节。仅确认合约存在。</p>:<><p>增发权限　{r.mint===null?'已撤销':r.mint}<br/>冻结权限　{r.freeze===null?'已撤销':r.freeze??'未知'}</p><a target="_blank" rel="noreferrer" href={'https://solscan.io/token/'+id}>Solana · Slot {r.slot} ↗</a></>}
 </div>
}
function Claims({id,tick}){
 const [data,set]=state(null)
 effect(()=>{let stop=false;get('claims?q='+id).then(a=>{if(!stop)set(a)}).catch(()=>{if(!stop)set({failed:true})});return()=>{stop=true}},[id,tick])
 if(!data)return <p>正在比对 Pump.fun 原文与公开记录…</p>
 return <div className="audit">
 {data.failed&&<p>此次未能读取 Pump.fun 原文，已有内容仅供历史回看。</p>}
 {!data.failed&&!data.claims.length&&<p>当前简介中未识别到支持的承诺。其他渠道尚未覆盖。</p>}
 {data.claims?.map((c,i)=><div key={i} className="finding">
 <div className="row"><b>{c.kind}</b><mark>{c.status}</mark></div>
 <blockquote>{c.quote}</blockquote>
 <p>{c.reason}</p>
 {c.deadline&&<p>截止 {time(c.deadline)}</p>}
 {c.key==='live'&&<details><summary>近 24 小时在播采样 · {data.samples.length} 个分钟点</summary><p>取自 Pump.fun 在播列表。未采到不等于离线，列表可能缓存。</p><p>{data.samples.slice(0,10).map(time).join(' / ')}</p></details>}
 </div>)}
 {data.seen&&<><a href={data.url} target="_blank" rel="noreferrer">Pump.fun 原文 ↗</a><p>首次采集 {time(data.seen)}<br/>最近读取 {time(data.latest)}<br/>平台简介未经发布者签名核验，机器提取可能有误。</p>
 {data.history?.length>0&&<details><summary>历史版本</summary>{data.history.map(h=><p key={h.seen}>{time(h.seen)} · {h.text}</p>)}</details>}</>}
 </div>
}
function App(){
 const [db,set]=state({}),[errors,err]=state({}),[page,go]=state('首页'),[q,type]=state(''),[results,show]=state([]),[selected,open]=state(null),[msg,say]=state(''),[saved,save]=local('saved',[]),[notes,write]=local('notes',[]),[votes,vote]=local('votes',{}),[filter,choose]=state('全部'),[busy,spin]=state(false)
 const {pump=[],x=[],cto=[],block}=db
 const all=[...pump,...x,...cto]
 async function refresh(){
 spin(true)
 await Promise.all(['pump','x','cto','block','claims','archive'].map(async k=>{try{const v=await get(k);set(a=>({...a,[k]:v}));err(a=>({...a,[k]:null}))}catch{err(a=>({...a,[k]:true}))}}))
 spin(false)
 }
 effect(()=>{refresh();const i=setInterval(refresh,60000);const esc=e=>{if(e.key==='Escape')open(null)};window.addEventListener('keydown',esc);return()=>{clearInterval(i);window.removeEventListener('keydown',esc)}},[])
 effect(()=>{if(msg){const i=setTimeout(()=>say(''),2400);return()=>clearTimeout(i)}},[msg])
 function nav(p){go(p);open(null);choose('全部');window.scrollTo(0,0)}
 async function search(e){
 e.preventDefault()
 const term=q.trim().replace(/^\$/,'').replace(/^https?:\/\/(www\.)?pump\.fun\/coin\/([^/?#]+).*$/i,'$2')
 if(!term)return
 const match=[...all,...(db.claims?.feed||[])].filter(p=>p.id===term||p.id.startsWith('0x')&&p.id.toLowerCase()===term.toLowerCase())
 if(match.length){open(match[0]);return}
 if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(term)){
 try{const a=await get('claims?q='+term);if(a.id){open(a);return}}catch{}
 }
 const found=term.length>30?[]:all.filter(p=>(p.symbol+' '+p.name).toLowerCase().includes(term.toLowerCase()))
 nav('搜索结果'); show(null)
 try{const a=await get('search?q='+encodeURIComponent(term));show([...new Map([...a,...found].map(p=>[p.id,p])).values()])}catch{show(found.length?found:false)}
 }
 const copy=async s=>{try{await navigator.clipboard.writeText(s);say('已复制')}catch{window.prompt('复制内容',s)}}
 function star(p){const on=saved.some(a=>a.id===p.id);return <button aria-label={on?'取消关注':'关注'} onClick={()=>{save(on?saved.filter(a=>a.id!==p.id):[p,...saved]);say(on?'已取消关注':'已保存到本机')}}><Star fill={on?'#ffda10':'none'}/></button>}
 function card(p){
 return <article key={p.id}><div className="row"><button className="identity" onClick={()=>open(p)}><Avatar p={p}/><div><strong>${p.symbol}</strong><small>{p.name}</small></div></button>{star(p)}</div>
 <button className="address" onClick={()=>copy(p.id)}>{short(p.id)} <Copy size={14}/></button>
 <div className="numbers"><div>市值<b>{usd(p.cap)}</b></div><div>24h 交易量<b>{usd(p.volume)}</b></div></div>
 <button className="row bottom" onClick={()=>open(p)}><label>{p.directoryTime?'X Layer · 目录':p.claim?'CTO · Solana':p.chain}</label>查看档案 <ArrowRight size={17}/></button></article>}
 function grid(a){return a?.length?<div className="grid">{a.map(card)}</div>:<p>{a===null||busy?'正在读取来源…':a===false?'查询失败，请稍后重试。':page==='我的关注'?'点项目右上角的星标，保存到本机。':'暂无匹配数据，请检查名称或地址。'}</p>}
 const home=page==='首页',p=selected
 const watched=saved.map(s=>all.find(a=>a.id===s.id)||{...s,cap:null,volume:null})
 const list=page==='我的关注'?watched:page==='搜索结果'?results:page==='CTO Watch'?cto:filter==='X Layer'?x:filter==='Pump.fun'?pump:[...pump.slice(0,3),...x,...pump.slice(3)]
 const feed=db.claims?.feed||[]
 const linked=pump.filter(a=>a.twitter?.includes('/status/'))
 const challenges=pump.filter(a=>a.complete===false)
 return <>
 <header><button className="brand" onClick={()=>nav('首页')}><img src="/logo.svg"/>MemeProof</button><nav>{['首页','发现','MemeLeague','CTO Watch'].map(n=><button key={n} className={page===n?'active':''} onClick={()=>nav(n)}>{n}</button>)}</nav>
 <button className="black" onClick={()=>nav('我的关注')}><Star size={18}/>我的关注 {saved.length||''}</button></header>
 {home&&<section><div className="art"/><div className="intro"><h1>查承诺，<span>看兑现。</span></h1><h3>追踪 Meme 项目承诺，用证据看懂项目信誉。</h3>
 <form onSubmit={search}><Search/><input required maxLength="180" value={q} onChange={e=>type(e.target.value)} placeholder="代币名称、地址或 Pump.fun 链接"/><button className="black">查询 <ArrowRight size={19}/></button></form>
 <div className="hot">在播 {pump.slice(0,3).map(a=><button key={a.id} onClick={()=>open(a)}>${a.symbol}</button>)}</div></div></section>}
 {home&&<div className="watch">
 <Background open={open}/>{linked.length>0&&<div className="xlist"><b>X 原帖关联</b>{linked.slice(0,5).map(a=><button key={a.id} onClick={()=>open(a)}>{a.symbol} ↗</button>)}</div>}
 {db.archive?.length>0&&<details className="archive"><summary>本机核验历史 · 锁仓与销毁</summary>{db.archive.map(a=><button className="feed" key={a.digest} onClick={()=>open({id:a.id,symbol:short(a.id),chain:'历史快照',archive:a.digest})}>{a.burn?'销毁':'锁仓'} · {short(a.id)} · {time(a.checked)}</button>)}</details>}
 <div className="row"><h2>承诺追踪</h2><small>本轮在播 {db.claims?.count??'…'} 个项目</small></div>
 <p>Pump.fun 简介候选 · 含历史项目 · {db.claims?.error?'采集失败，显示历史记录':time(db.claims?.checked)} · 点击查看证据</p>
 {feed.length===0&&<p>{db.claims?'暂未发现匹配的公开声明':'正在读取公开声明…'}</p>}
 {feed.slice(0,5).map(a=><button key={a.id} className="entry" onClick={()=>open(pump.find(b=>b.id===a.id)||a)}>
 <b>{a.symbol}</b><label>{a.claims[0].kind}{a.claims.length>1?' +'+(a.claims.length-1):''}</label><small>{a.claims[0].quote}</small><mark>{a.claims[0].status}</mark><ChevronRight size={16}/></button>)}
 {feed.length>5&&<details><summary>全部 {feed.length} 个项目</summary>{feed.slice(5).map(a=><button className="feed" key={a.id} onClick={()=>open(a)}>{a.symbol} · {a.claims[0].kind} · {a.claims[0].status}</button>)}</details>}
 </div>}
 <div className="row title"><h2>{home?'活跃项目':page}</h2><button aria-label="刷新数据" onClick={refresh} disabled={busy}><RefreshCw size={17} className={busy?'spin':''}/></button>{home&&<button className="right" onClick={()=>nav('发现')}>查看全部 <ArrowRight size={18}/></button>}</div>
 {Object.entries(errors).filter(([,v])=>v).map(([k])=><p key={k}>{({archive:'核验历史',claims:'承诺采集',x:'GeckoTerminal',block:'X Layer RPC',pump:'Pump.fun',cto:'DEX Screener'})[k]} 暂不可用，已有内容可能过期。</p>)}
 {page==='发现'&&<nav>{['全部','Pump.fun','X Layer'].map(f=><button key={f} className={filter===f?'active':''} onClick={()=>choose(f)}>{f}</button>)}</nav>}
 {page==='CTO Watch'&&<p>DEX Screener 收录的 Solana 社区接管申领。申领本身不能证明链上权限已经移交。</p>}
 {page==='MemeLeague'?<><p>判断下列项目能否完成 Pump.fun 联合曲线。选择仅保存在本机，暂不计分。</p>{challenges.length===0&&<p>当前来源中暂无可参与项目。</p>}{challenges.map(a=><article className="row game" key={a.id}><button onClick={()=>open(a)}><Avatar p={a}/>{a.symbol}</button>{votes[a.id]||['能完成','不能完成'].map(v=><button className="active" key={v} onClick={()=>vote({...votes,[a.id]:v})}>{v}</button>)}</article>)}</>:grid(home?pump.slice(0,3):list)}
 {home&&<><div className="row title"><h2>X Layer 主网</h2>{block&&<a className="right" target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/block/'+block.height}><Blocks size={18}/>#{block.height} · {block.count} 笔交易 ↗</a>}</div>
 {grid(x.slice(0,3))}<p>区块时间 {time(block?.time)} · {x[0]?.directoryTime?'行情源限流，暂仅展示 GeckoTerminal 交易池目录（采集于 '+time(x[0].directoryTime)+'），市值和交易量暂缺。':'交易池数据来自 GeckoTerminal，包含非 Meme 资产。'}</p>
 <div className="row title"><h2>社区接管动态</h2><button className="right" onClick={()=>nav('CTO Watch')}>CTO Watch <ArrowRight size={18}/></button></div>
 {cto.slice(0,4).map(a=><button key={a.id} className="feed" onClick={()=>open(a)}><Avatar p={a}/><b>{a.symbol}</b><small>{time(a.claim)}</small><ChevronRight/></button>)}</>}
 <footer>memeproof.fun　·　每分钟尝试刷新　·　市场数据不代表承诺已兑现</footer>
 {p&&<div className="shade" onMouseDown={e=>e.target===e.currentTarget&&open(null)}><article role="dialog" aria-modal="true"><div className="row"><Avatar key={p.id} p={p}/><h2>{p.symbol}</h2>{star(p)}<button onClick={()=>open(null)}><X/></button></div>
 {p.archive?<Evidence key={p.archive} id={p.id} archive={p.archive}/>:<>{p.directoryTime&&<p>行情暂缺 · 交易池资料采集于 {time(p.directoryTime)}</p>}<p>{p.name} · {p.chain}{p.dex?' / '+p.dex:''}</p><button className="wrap" onClick={()=>copy(p.id)}>{p.id}<Copy size={16}/></button>
 <div className="numbers"><div>市值<b>{usd(p.cap)}</b></div><div>24h 交易量<b>{usd(p.volume)}</b></div></div>
 {p.claim&&<p>社区申领时间 {time(p.claim)} · 权限移交待核实</p>}
 {p.description&&<><b>来源简介 · 未核实</b><p>{p.description}</p></>}
 {p.complete!=null&&<p>联合曲线 {p.complete?'已完成':'尚未完成'} · 最近交易 {time(p.time)}</p>}
 {p.creator&&<p>创建者　{p.creator}</p>}
 <div className="links">{safe(p.url)&&<a target="_blank" rel="noreferrer" href={p.url}>查看来源 <ExternalLink size={15}/></a>}{p.tx&&<a target="_blank" rel="noreferrer" href={'https://solscan.io/tx/'+p.tx}>创建交易 ↗</a>}<button onClick={()=>copy(p.symbol+' · '+p.id+' '+p.url)}><Share2 size={16}/>复制分享</button></div>
 {!p.id.startsWith('0x')&&<Evidence key={'ev'+p.id} id={p.id}/>}<h3>承诺追踪</h3>{p.id.startsWith('0x')?<p>X Layer 项目尚无自动声明来源。</p>:<Claims key={p.id} id={p.id} tick={db.claims?.checked}/>}<Proof key={p.id} id={p.id}/><h3>个人记录</h3>
 {notes.filter(n=>n.id===p.id).map(n=><div className="note" key={n.at}><b>{n.text}</b><p>截止 {n.date} · 个人记录，待核实</p><a href={n.url} target="_blank" rel="noreferrer">原文 ↗</a>　<button onClick={()=>write(notes.filter(x=>x.at!==n.at))}>移除</button></div>)}
 <form className="note" onSubmit={e=>{e.preventDefault();const n=Object.fromEntries(new FormData(e.target));if(!safe(n.url)||!n.text.trim())return say('请填写承诺和 HTTPS 来源');write([{...n,id:p.id,at:Date.now()},...notes]);e.target.reset();say('已存到本机')}}><input name="text" required placeholder="承诺原文" maxLength="300"/><input type="url" required name="url" placeholder="https:// 声明来源"/><input type="date" required name="date" aria-label="截止日期"/><button className="black"><BookmarkPlus size={17}/>记录承诺</button></form></>}
 </article></div>}
 {msg&&<aside>{msg}</aside>}</>}
createRoot(document.querySelector('#root')).render(<App/>)
