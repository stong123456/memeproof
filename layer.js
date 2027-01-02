import {history as saveVersions} from './proof-cache.js'
import {ixg,ixgReport} from './ixg.js'
import {archive} from './flow-history.js'
import {seeds} from './routes.js'
import {fade,feeHashes,mechanism} from './fee-flow.js'
import {hints} from './universe.js'
import {normalizeX,extraPosts} from './xpublic.js'
import {actionRule,actionVerdict,inspectTx} from './actions.js'
import { Interface, formatUnits } from 'ethers'
import {pool} from './cloud.js'
import { extract, deadlineOf } from './claims.js'
import { account, announcements } from './announcements.js'
import { marketQuote } from './library.js'
import { signSnapshot } from './seal.js'
import { fetchText } from './network.js'
const abi=new Interface(['function owner() view returns(address)','function totalSupply() view returns(uint256)','function decimals() view returns(uint8)','function paused() view returns(bool)'])
const zero='0x'+'0'.repeat(40)
const map={owner:'放弃所有权', supply:'供应量上限', resume:'解除暂停'}
export function parsePromises(text,source,linked=false){
 const result=[]
 for(const raw of text.slice(0,6000).split(/(?<=[.!?])\s+|[。！\r\n]+/)){
  const quote=raw.trim()
  if(!quote || quote.length>700 || /[?？]|\b(not|might|if|may|could|never|cannot|no plans)\b|不承诺|不会|不放弃|可能|如果|并非|没有|未放弃|是否|假如|n't/i.test(quote))continue
  const deadline=deadlineOf(quote)
  const core=quote.replace(/[.!]$/,'').replace(/\s*(?:by |截止|截至)\s*\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z$/i,'').trim()
  const cap=core.match(/^(?:total supply (?:will be |is )?(?:at most|<=)|总供应量(?:将)?不超过)\s*(\d{1,35}(?:\.\d{1,18})?)$/i)
  const rule=cap?'supply':/^(?:we (?:will )?renounce (?:contract )?ownership|ownership (?:is )?renounced|(?:我们)?(?:将|已)?放弃(?:合约)?所有权)$/i.test(core)?'owner':/^(?:we will unpause (?:the )?contract|(?:我们)?将解除合约暂停)$/i.test(core)?'resume':null
  const item={quote,source,linked,deadline}
  const action=actionRule(quote)
  if(action)result.push({...item,...action})
  else if(rule)result.push({...item,rule,kind:map[rule],target:cap?.[1]})
  else{
   const generic=extract(quote).filter(c=>!['live','mint','freeze'].includes(c.key))
   if(generic.length)for(const c of generic)result.push({...item,kind:c.kind})
   else if(/renounc|放弃所有权|burn|销毁|锁仓|分红|手续费|回购|\bfees?\b/i.test(quote))result.push({...item,kind:'公开表述'})
  }
 }
 return result.slice(0,12)
}
function compare(a,b){
 const scaled=s=>{const [w,f='']=s.split('.');return BigInt(w+f.padEnd(80,'0'))}
 return scaled(a)<=scaled(b)
}
export function judge(c,state){
 const pending={...c,status:'待核实',reason:'缺少可直接验证的条件，不能据此判定履约。'}
 if(!c.rule||!state)return pending
 const actual=state[c.rule]
 if(actual==null)return {...pending,reason:'此区块未读到对应合约字段。'}
 const ok=c.rule==='owner'?actual===zero:c.rule==='resume'?actual===false:compare(actual,c.target)
 const reason=map[c.rule]+' · 区块 #'+state.height+' · '+String(actual)
 if(c.linked && c.deadline && state.deadlineBlock===c.deadline && state.time>=c.published && c.firstSeen<c.deadline)
   return {...c,status:ok?'按期完成':'未达标',reason,block:state.height,blockHash:state.hash,criterion:c.rule+':'+c.deadline}
 return {...c,status:ok?'状态已核实':c.deadline>state.time?'进行中':'待核实',reason:reason+'。仅核对当前状态，不证明按期完成。'}
}
const hex=n=>'0x'+n.toString(16)
export async function inspectState(id,rpc,deadline=null){
 if(Number(await rpc('eth_chainId'))!==196)throw Error('chain')
 const head=Number(await rpc('eth_blockNumber'))-12
 const block=n=>rpc('eth_getBlockByNumber',[hex(n),false])
 let b=await block(head)
 if(deadline){
   if(Number(b.timestamp)*1000<=deadline)throw Error('unconfirmed')
   let hi=head,lo=Math.max(0,head-500000)
   if(Number((await block(lo)).timestamp)*1000>deadline)throw Error('old')
   while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2)
    if(Number((await block(mid)).timestamp)*1000>deadline)hi=mid
    else lo=mid
   }
   b=await block(lo)
   const next=await block(hi)
   if(next.parentHash!==b.hash || Number(next.timestamp)*1000<=deadline||Number(b.timestamp)*1000>deadline)throw Error('boundary')
 }
 if(!b.hash||!Number.isSafeInteger(Number(b.number))||!Number(b.timestamp))throw Error('block')
 async function call(k){
   try{
    const raw=await rpc('eth_call',[{to:id,data:abi.encodeFunctionData(k)},b.number])
    return abi.decodeFunctionResult(k,raw)[0]
   }catch{return null}
 }
 const [owner,total,dec,resume]=await Promise.all(['owner','totalSupply','decimals','paused'].map(call))
 if((await block(Number(b.number))).hash!==b.hash)throw Error('reorg')
 return {height:Number(b.number),hash:b.hash,time:Number(b.timestamp)*1000,deadlineBlock:deadline,
   owner:owner?.toLowerCase()??null,supply:total!=null&&dec!=null&&dec<=80n?formatUnits(total,dec):null,resume}
}
const cache=new Map()
export function layerPromises(id,rpc){
 const old=cache.get(id)
 if(old?.until>Date.now())return old.task
 const task=collect(id,rpc).then(async receipt=>{
   const s=JSON.parse(receipt.payload)
   if(pool && (s.profileRead || s.state)){
     if(s.profileRead && s.description)await saveVersions(receipt).catch(()=>console.warn('Profile versions delayed'))
     await archive(pool,id,s.symbol,s.claims).catch(()=>console.warn("Flow archive unavailable"))
     const prior=await pool.query('select body from mp.observations where mint=$1',[id]).catch(()=>null)
     if(prior){
       const body=observation(prior.rows[0]?.body,s)
       await pool.query("insert into mp.observations(mint,scanned,body) values($1,0,$2) on conflict(mint) do update set body=excluded.body where coalesce((mp.observations.body->>'checked')::bigint,0)<$3",[id,body,s.checked]).catch(()=>console.warn('X Layer observation unavailable'))
     }
   }
   return receipt
 })
 if(cache.size>=128)cache.delete(cache.keys().next().value)
 cache.set(id,{task,until:Date.now()+180000})
 return task
}
async function collect(id,rpc){
 const [q,state]=await Promise.all([marketQuote(id),inspectState(id,rpc).catch(()=>null)])
 const source='https://web3.okx.com/zh-hans/token/x-layer/'+id
 const profile=q.profile||{}
 const description=Object.entries(profile).filter(([k])=>/desc|about|introduction/i.test(k)).map(([,v])=>v).join('\n').slice(0,3500)
 const twitter=Object.values(profile).map(normalizeX).find(Boolean)
 const a=account(twitter)
 const posts=[]
 if(a){
   const [social,extra]=await Promise.all([announcements({id,twitter}).catch(()=>null),extraPosts(a).catch(()=>[])])
   posts.push(...extra.filter(p=>!p.primary))
   for(const p of social?.posts||[])if(p.handle?.toLowerCase()===a.handle.toLowerCase() || p.source.startsWith('https://x.com/'+a.handle+'/status/'))posts.push(p)
   posts.push(...extra.filter(p=>p.primary))
   if(!a.id){
     try{
       const html=await fetchText('https://syndication.twitter.com/srv/timeline-profile/screen-name/'+a.handle,{signal:AbortSignal.timeout(4500)})
       const raw=html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1]
       for(const entry of JSON.parse(raw).props.pageProps.timeline.entries.slice(0,20)){
         const t=entry.content?.tweet
         if(!t?.full_text||t.user?.screen_name?.toLowerCase()!==a.handle.toLowerCase()||t.retweeted_status||t.is_quote_status||!(/^\d{10,22}$/).test(t.id_str))continue
         posts.push({text:t.full_text,source:'https://x.com/'+a.handle+'/status/'+t.id_str,primary:true,date:t.created_at})
       }
     }catch { /* Ignore unavailable posts, never infer a claim. */ }
   }
 }
 const candidates=parsePromises(description,source)
 const distinct=[...new Map(posts.map(p=>[p.source,p])).values()]
 const bound=distinct.filter(p=>typeof p.text==='string' && p.text.toLowerCase().split(/\r?\n/).some(line=>/^(?:(?:ca|contract|合约地址|合约)\s*[:：]?\s*)?0x[a-f0-9]{40}$/.test(line.trim())&&line.trim().endsWith(id)))
 for(const p of bound){
   const published=Date.parse(p.date)
   for(const c of parsePromises(p.text,p.source,true)){
     c.published=Number.isFinite(published)?published:null
     c.token=id
     c.linked=!!p.primary&&Number.isFinite(published)&&published<c.deadline
     candidates.push(c)
   }
 }
 const previous=pool?await pool.query('select body from mp.observations where mint=$1',[id]).catch(()=>null):null
 const indexed=pool?await pool.query("select claim from mp.flow_history where mint=$1 order by at_ms desc limit 12",[id]).catch(()=>null):null
 const earlier=[...(previous?.rows[0]?.body?.claims||[]),...(indexed?.rows||[]).map(r=>r.claim)]
 for(const c of candidates){
   c.firstSeen=earlier.find(x=>x.source===c.source&&x.quote===c.quote&&x.kind===c.kind)?.firstSeen??Date.now()
 }
 for(const c of earlier){
   if(!c.linked||(!c.rule&&!c.action)||!c.deadline||!c.source.startsWith('https://x.com/'))continue
   if(!candidates.some(v=>v.source===c.source&&v.quote===c.quote))candidates.push(c)
 }
 const unique=[...new Map(candidates.map(c=>[c.source+c.kind+c.quote,c])).values()].slice(0,16)
 const checks=new Map()
 for(const c of unique)if(c.linked&&c.firstSeen<c.deadline&&c.rule&&state&&c.deadline<state.time&&!c.criterion&&!checks.has(c.deadline)&&checks.size<3)
   checks.set(c.deadline,inspectState(id,rpc,c.deadline).catch(()=>null))
 await Promise.all([...checks].map(async ([key,p])=>checks.set(key,await p)))
 const hashes=new Set(id===fade&&state?await feeHashes(state,rpc):[])
 for(const post of bound)for(const h of post.text.match(/\b0x[0-9a-f]{64}\b/gi)||[])hashes.add(h.toLowerCase())
 if(state){
   for(const c of unique.filter(c=>c.action&&c.linked&&c.firstSeen<c.deadline&&!c.criterion).slice(0,2)){
     const topics=['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef']
     if(c.kind==='回购')topics.push(null)
     topics.push('0x'+c.actor.slice(2).padStart(64,'0'))
     const logs=await rpc('eth_getLogs',[{address:id,topics,fromBlock:hex(Math.max(0,state.height-99)),toBlock:hex(state.height)}]).catch(()=>[])
     for(const l of logs.slice(-3))if(l.transactionHash)hashes.add(l.transactionHash)
   }
 }
 for(const h of hints(id))hashes.add(h.txid)
 if(state&&hashes.size<3){
   const dest=['0','dead'].map(v=>'0x'+v.padStart(64,'0'))
   const topics=['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',null,dest]
   const logs=await rpc('eth_getLogs',[{address:id,topics,fromBlock:hex(Math.max(0,state.height-99)),toBlock:hex(state.height)}]).catch(()=>[])
   for(const l of logs.slice(-2))if(l.transactionHash)hashes.add(l.transactionHash)
 }
 const priorFlows=earlier.filter(c=>c.mechanism)
 for(const tx of seeds[id]||[]){
   if(!priorFlows.some(c=>c.txid===tx&&(id!=='0x8d03584c698edd8bb9e53491158dbfe328460838'||c.feeTx)&&(id===fade?c.buyback!=null:c.checkedPath>=2&&(!["池内转黑洞","兑换后转黑洞"].includes(c.kind)||c.accounted))))hashes.add(tx)
 }
 for(const c of priorFlows)if((c.buyback&&!c.exact&&!c.reconciled&&id===fade)||(!c.accounted&&['钩子回购转黑洞','路由回购转黑洞','钩子转黑洞','池内转黑洞'].includes(c.kind)&&seeds[id]&&c.at>Date.now()-86400000))hashes.add(c.txid)
 const records=[]
 const pending=[...hashes].slice(0,seeds[id]?9:3)
 while(pending.length){
   const batch=await Promise.all(pending.splice(0,2).map(h=>inspectTx(id,h,rpc).catch(()=>null)))
   records.push(...batch.filter(Boolean))
 }
 const claims=unique.map(c=>{
   const prior=previous?.rows[0]?.body?.claims?.find(x=>x.source===c.source&&x.quote===c.quote&&x.criterion)
   if(prior)return prior
   if(c.action)return actionVerdict(c,records)
   return judge(c,checks.get(c.deadline)||state)
 })
 claims.push(...mechanism(records,earlier,id))
 const ratio=id===ixg&&pool?await ixgReport(pool).catch(()=>null):null
 return signSnapshot({kind:'statement',ratio,chain:196,token:id,symbol:q.symbol,source,description,twitter,
   checked:Date.now(),state,checks:[...checks.values()].filter(Boolean),claims,posts:bound.length,records,
   mentions:distinct.slice(0,6).map(p=>({url:p.source,text:p.text.slice(0,450),primary:!!p.primary,bound:bound.includes(p)})),profileRead:!!q.at})
}
export function observation(prev,s){
 const old=prev?.claims||[],events=[]
 const add=(title,text,source)=>events.push({title,text:text.slice(0,500),source,at:s.checked})
 const key=c=>c.source+c.kind+c.quote
 const current=s.claims.slice()
 const seen=new Set(prev?.transactions||[])
 for(const r of s.records||[]){
   if(seen.has(r.txid)||!r.facts.length)continue
   seen.add(r.txid)
   if(r.facts.some(f=>f.kind.endsWith('转黑洞')))continue
   for(const f of r.facts)add('链上线索 · '+f.kind,f.amount+' · '+f.method+'。项目归属和承诺需单独核对。','https://www.oklink.com/x-layer/tx/'+r.txid)
 }
 const mentions=s.mentions||[]
 for(const p of mentions){
   const last=prev?.mentions?.find(x=>x.url===p.url)
   if(p.bound&&(!last||last.text!==p.text))add(last?'X 公告改写':'X 公告收录',p.text,p.url)
 }
 for(const c of current){
   const before=old.find(x=>key(x)===key(c))
   if(!before)add(c.mechanism?(s.symbol||'FADE')+' · '+c.kind+' · '+c.status:'X Layer · 新增公开声明',c.quote,c.source)
   else if(c.feeTx&&!before.feeTx)add("发行钱包 · 费用领取已核对",c.reason,c.source)
   else if(c.accounted&&!before.accounted)add((s.symbol||"X Layer")+" · 资金对账更新",c.reason,c.source)
   else if(c.reconciled&&!before.reconciled)add('FADE · 已核对上期留存',c.reason,c.source)
   else if(before.status!==c.status)add('核验更新 · '+c.status,c.quote+' '+c.reason,c.source)
 }
 for(const c of old)if(!c.mechanism&&!current.some(x=>key(x)===key(c))){
   if(c.source===s.source&&s.description&&prev.description!==s.description)add('公开简介已改写',c.quote,c.source)
   else current.push(c)
 }
 if(prev?.description && s.description && prev.description!==s.description && !events.some(e=>e.title==='公开简介已改写'))add('公开简介已改写',s.description,s.source)
 if(!prev?.checked)add('X Layer · 首次采样',s.description||'已开始核对公开资料和合约状态。',s.source)
 return {symbol:s.symbol||prev?.symbol,checked:s.checked,transactions:[...seen].slice(-100),mentions:mentions.length?mentions:prev?.mentions||[],description:s.description||prev?.description,limited:true,claims:current.slice(0,30),
   errors:[...(!s.profileRead?['资料暂缺']:[]),...(!s.state?['链上读取暂缺']:[])],
   events:[...events,...(prev?.events||[])].slice(0,60)}
}
