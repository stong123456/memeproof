import React,{useEffect,useState} from 'react'
const query=async path=>{
 const r=await fetch('/api/'+path)
 if(!r.ok)throw Error('节点核对失败，请稍后复查')
 return r.json()
}
const date=n=>n?new Date(n).toLocaleString('zh-CN',{hour12:false}):'等待首次同步'
const short=x=>x.slice(0,5)+'…'+x.slice(-5)
export function Background({open}){
 const [s,set]=useState({rows:[]}),[posts,news]=useState([]),[id,pick]=useState(''),[page,turn]=useState(0),[items,show]=useState([]),[error,fail]=useState(false)
 useEffect(()=>{
 let on=true
 const update=async()=>{try{
 const [w,p,a]=await Promise.all([query('watch'),query('posts'),id?query('events?q='+id+':'+page):[]])
 if(on){set(w);news(p);show(a);fail(false)}
 }catch{if(on)fail(true)}}
 update();const timer=setInterval(update,15000);return()=>{on=false;clearInterval(timer)}
 },[id,page])
 const total=k=>s.rows.reduce((n,a)=>n+a[k],0)
 return <div className="monitor">
 {s.localOnly?<p>免费网页版按需查询钱包，服务休眠或重启后历史可能清空。请下载签名凭证。</p>:<details><summary>创建钱包监控 · {error?'读取失败':Date.now()-s.pulse<45000?'运行中':'等待心跳'}　{total('parsed')} / {total('total')} 笔已解析</summary>
 <p>打开 Pump.fun 档案会自动跟踪创建钱包。先收集已确认的成功交易，再逐笔解析。后台持续补历史，未解析的记录会重试。</p>
 {s.rows.map(a=><button className="feed" key={a.id} onClick={()=>{pick(a.id);turn(0);show([])}}><b>{a.symbol}</b><small>{short(a.creator)} · {a.parsed}/{a.total} · {a.issue?'节点重试中':a.done?'已翻至节点历史末页':'回补中'} · {date(a.latest)}</small></button>)}
 {id&&<><a href={'https://solscan.io/account/'+s.rows.find(a=>a.id===id)?.creator} target="_blank" rel="noreferrer">在 Solscan 查看钱包 ↗</a>
 <div className="links"><button disabled={!page} onClick={()=>turn(page-1)}>上一页</button>第 {page+1} 页<button disabled={items.length<50} onClick={()=>turn(page+1)}>下一页</button></div>
 <div className="history">{items.map(t=><a key={t.signature} target="_blank" rel="noreferrer" href={'https://solscan.io/tx/'+t.signature}>{date(t.time)} · {t.signed?'已签名':'涉及该钱包'} · {t.related?'本币净变动 '+t.delta+'（原始单位）':'其他活动'}{t.burns.length?' · 销毁':''} ↗</a>)}</div></>}
 </details>}
 <details><summary>公开 X 原帖 · {posts.length} 条承诺线索</summary>
 <p>从 Pump.fun 和 DEX Screener 收集公开链接，通过免费接口读取原文。只表示资料关联，未认证团队身份，也未覆盖完整时间线。</p>
 {posts.map(p=><div className="finding" key={p.mint+p.id}><a href={p.source} target="_blank" rel="noreferrer">@{p.handle} · {p.mentionsMint?'含本币地址':'归属待核实'} ↗</a><p>{p.text}</p><button onClick={()=>open({id:p.mint,chain:'Solana',symbol:short(p.mint),url:p.source})}>核对 {short(p.mint)} →</button></div>)}
 </details></div>
}
export function Anchor({receipt,pin}){
 const key='memeproof:tx:'+receipt.digest
 const [a,set]=useState(null),[busy,spin]=useState(false),[message,say]=useState(''),[tx,save]=useState(localStorage.getItem(key)||'')
 async function check(hash=tx){
 pin();spin(true);say('')
 try{const result=await query('anchor?q='+receipt.digest+(hash?':'+hash:''));set(result)}
 catch(e){say(e.message)}finally{spin(false)}
 }
 useEffect(()=>{if(tx)check(tx);else query('stored?q='+receipt.digest).then(result=>{if(result.txid)save(result.txid)}).catch(()=>{})},[tx])
 useEffect(()=>{if(!a?.pending)return;const timer=setTimeout(()=>check(a.txid),10000);return()=>clearTimeout(timer)},[a])
 async function send(){
 spin(true)
 try{
 const w=window.okxwallet?.ethereum||window.okxwallet||window.ethereum
 if(!w?.request)throw Error('请在安装钱包扩展的浏览器中打开本地页面')
 if(Number(await w.request({method:'eth_chainId'}))!==196)throw Error('请先将钱包切换到 X Layer 主网')
 const [from]=await w.request({method:'eth_requestAccounts'})
 const hash=await w.request({method:'eth_sendTransaction',params:[{from,data:a.data,value:'0x0',chainId:'0xc4'}]})
 localStorage.setItem(key,hash);save(hash);set({pending:true,txid:hash})
 }catch(e){say(e.message)}finally{spin(false)}
 }
 return <div className="anchor"><b>X Layer 永久存证</b>
 {a?.addr?<p>已核对合约 · 区块 #{a.block}<a target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/tx/'+a.txid}>{a.txid} ↗</a>{a.addr}</p>:<>
 <p>每份快照部署一份不可修改的摘要合约。公钥、签名与摘要公开，原始内容请另存。需要钱包确认并支付 OKB 网络费。</p>
 {a?.data&&!tx?<><p>模拟通过 · 预计 {a.estimate} OKB，实际以钱包为准</p><button disabled={busy} onClick={send}>在钱包中确认部署</button></>:<button disabled={busy} onClick={()=>check()}>{busy?'核对中…':tx?'复查交易':'模拟存证并估算费用'}</button>}
 {tx&&<p>待核验 · {tx}</p>}</>}
 {message&&<p>{message}</p>}</div>
}
