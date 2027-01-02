import {ledgerHook} from './swap-paths.js'
import {runtimeProfile,routerFingerprint} from './fingerprint.js'
import {detect,reconcile,accountRoute} from './routes.js'
import {feeFlow} from './fee-flow.js'
import {Interface,id as hash,formatUnits,parseUnits} from 'ethers'
const zero='0x'+'0'.repeat(40)
const dead='0x'+'0'.repeat(36)+'dead'
const event=hash('Transfer(address,address,uint256)')
const swaps=new Set(['Swap(address,uint256,uint256,uint256,uint256,address)','Swap(address,address,int256,int256,uint160,uint128,int24)'].map(hash))
function swapMatches(l,pool,token0In,paid,out){
 if(lower(l.address)!==pool||l.topics?.length!==3||!swaps.has(l.topics[0]))return false
 const v2=l.topics[0]===[...swaps][0]
 if(!/^0x[a-f0-9]+$/i.test(l.data)||l.data.length!==(v2?258:322))return false
 const words=l.data.slice(2).match(/.{64}/g).map(w=>BigInt('0x'+w))
 if(v2)return (token0In?[paid,0n,0n,out]:[0n,paid,out,0n]).every((n,i)=>words[i]===n)
 return (token0In?[paid,-out]:[-out,paid]).every((n,i)=>BigInt.asIntN(256,words[i])===n)
}
const abi=new Interface(['totalSupply() view returns(uint256)','decimals() view returns(uint8)','token0() view returns(address)','token1() view returns(address)','balanceOf(address) view returns(uint256)','end() view returns(uint256)','start() view returns(uint256)','released(address) view returns(uint256)','releasable(address) view returns(uint256)','beneficiary() view returns(address)','releaseTime() view returns(uint256)','token() view returns(address)'].map(x=>'function '+x))
const address=/^0x[0-9a-f]{40}$/i
const tx=/^0x[0-9a-f]{64}$/i
const lower=s=>s?.toLowerCase()
export function transfers(logs){
 return logs.filter(l=>!l.removed&&l.topics?.length===3&&l.topics[0]===event&&l.topics.slice(1).every(t=>/^0x0{24}[0-9a-f]{40}$/i.test(t))&&tx.test(l.data)).map(l=>({token:lower(l.address),from:'0x'+lower(l.topics[1].slice(-40)),to:'0x'+lower(l.topics[2].slice(-40)),raw:BigInt(l.data)})).filter(l=>l.raw>0n)
}
export async function inspectTx(token,txid,rpc,capture){
 token=lower(token);txid=lower(txid)
 if(!address.test(token)||!tx.test(txid)||Number(await rpc('eth_chainId'))!==196)throw Error('wrong chain')
 const [r,head]=await Promise.all([rpc('eth_getTransactionReceipt',[txid]),rpc('eth_blockNumber')])
 if(!r||lower(r.transactionHash)!==txid||r.status!=='0x1'||!address.test(r.from)||!tx.test(r.blockHash)||!Number.isSafeInteger(Number(r.blockNumber))||!(Number(head)>=Number(r.blockNumber)+12))throw Error('交易未确认')
 const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false])
 if(block.hash!==r.blockHash||!block.transactions.includes(txid)||!Number(block.timestamp))throw Error('区块不匹配')
 const logs=r.logs.filter(l=>l.blockHash===r.blockHash&&l.transactionHash===txid&&!l.removed)
 const all=transfers(logs),moves=all.filter(x=>x.token===token&&x.from!==zero)
 const sender=lower(r.from)
 async function call(to,k,args=[],height=r.blockNumber){
  try{
   const res=await rpc('eth_call',[{to,data:abi.encodeFunctionData(k,args)},height])
   const v=abi.decodeFunctionResult(k,res)[0]
   return typeof v==='string'?lower(v):v
  }catch{return null}
 }
 const decimals=await call(token,'decimals')
 if(decimals==null||decimals>80n)throw Error('精度未知')
 const facts=[]
 const when=Number(block.timestamp)*1000
 for(const m of moves.slice(0,12)){
  const amount=formatUnits(m.raw,decimals)
  const base={amount,from:m.from,to:m.to}
  if(m.to===zero||m.to===dead){

    const [before,after]=m.to===zero?await Promise.all([call(token,'totalSupply',[],'0x'+(Number(r.blockNumber)-1).toString(16)),call(token,'totalSupply')]):[]
    const reduced=before!=null&&after!=null&&before-after===m.raw&&moves.filter(x=>x.to===zero).length===1
    facts.push({...base,kind:'销毁',method:reduced?'零地址事件与区块净供应减少量一致':m.to===zero?'零地址事件，未核实净供应减少':'转入黑洞地址，未证明总供应减少',direct:reduced&&m.from===sender})
  }
  if(m.to===sender&&m.from!==sender&&logs.some(l=>lower(l.address)===m.from&&swaps.has(l.topics[0]))){
   const [a,b]=await Promise.all([call(m.from,'token0'),call(m.from,'token1')])
   const quote=a===token?b:b===token?a:null
   const paid=all.find(p=>p.token===quote&&p.from===sender&&p.to===m.from)
   if(quote && quote!==token && paid && logs.some(l=>swapMatches(l,m.from,a===quote,paid.raw,m.raw)) && !all.some(p=>(p.token===token&&p.from===sender)||(p.token===quote&&p.to===sender)))
    facts.push({...base,kind:'回购',method:'同池 Swap 与付款、收币流水匹配，需另核对项目钱包',quote,paidRaw:String(paid.raw),direct:true})
  }
  if(m.from===sender&&m.to!==dead&&m.to!==zero&&m.to!==sender&&facts.length<6){
   const [end,release]=await Promise.all([call(m.to,'end'),call(m.to,'releaseTime')])
   if(!end&&!release)continue
   const [balance,beneficiary,lockedToken,start,releasable,released]=await Promise.all([call(token,'balanceOf',[m.to]),call(m.to,'beneficiary'),call(m.to,'token'),call(m.to,'start'),call(m.to,'releasable',[token]),call(m.to,'released',[token])])
   const cliff=release&&lockedToken===token&&beneficiary&&beneficiary!==zero?release:
    start&&end>start&&releasable===0n&&released===0n?start:null
   if(cliff&&Number.isSafeInteger(Number(cliff)*1000)&&Number(cliff)*1000>when&&balance>=m.raw)
     facts.push({...base,kind:'锁仓',method:'交易区块余额与时间锁接口匹配，未审计提前解锁权限',until:Number(cliff)*1000,direct:true})
  }
 }
 if((await rpc('eth_getBlockByNumber',[r.blockNumber,false])).hash!==block.hash)throw Error('区块已变更')
 const flow=feeFlow(token,logs)
 if(flow)facts.push(await reconcile(flow,txid,Number(r.blockNumber),rpc).catch(()=>flow))
 else {
   const profile=await routerFingerprint(token,logs,r.blockNumber,rpc)
   const route=detect(token,logs,Number(decimals),profile)
   if(route?.kind.startsWith('钩子')){
     const match=await runtimeProfile(route.executor===ledgerHook?"ledger":route.kind,r.blockNumber,rpc)
     if(match&&(!route.executor||route.executor===r.to)){
       route.profile=match
       const checked=await accountRoute(route,token,logs,r.blockNumber,rpc,decimals).catch(err=>{if(route.executor===ledgerHook)throw err;return route})
       if(route.executor!==ledgerHook||checked.accounted)facts.push(checked)
     }
   }else if(route?.kind==='池内转黑洞'||route?.kind==='交易池兑换转黑洞'){
     const pair=await Promise.all(['token0','token1'].map(k=>call(route.from,k)))
     if((!route.quote||pair[1-route.pairIndex]===route.quote)&&pair.includes(token)&&pair.every(Boolean)&&pair[0]!==pair[1])facts.push(await accountRoute(route,token,logs,r.blockNumber,rpc,decimals,pair.indexOf(token)).catch(()=>route))
   }else if(route)facts.push(await accountRoute(route,token,logs,r.blockNumber,rpc,decimals).catch(()=>route))
 }
 if(typeof capture==="function")capture(logs)
 return {token,txid,sender,height:Number(r.blockNumber),blockHash:block.hash,time:when,decimals:Number(decimals),facts,transfers:moves.length}
}
export function actionRule(text){
 const m=text.match(/^(?:we will |我们将)(burn|buy back|lock|销毁|回购|锁仓)\s*(\d{1,35}(?:\.\d{1,18})?)\s*(?:tokens?|枚代币)\s*(?:from|钱包)\s*(0x[a-f0-9]{40})\s*(?:by |截止)\s*(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z)(?:\s*(?:until |锁至)\s*(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z))?[.!。]?$/i)
 if(!m||Number(m[2])<=0)return null
 const kind=({burn:'销毁','buy back':'回购',lock:'锁仓'})[lower(m[1])]||m[1]
 const until=m[5]?Date.parse(m[5]):null
 if(kind==='锁仓' ? !(until>Date.parse(m[4])) : m[5])return null
 return {kind,amount:m[2],actor:lower(m[3]),until,action:true}
}
export function actionVerdict(c,records){
 const result={...c,status:'待核实',reason:'尚无同时匹配金额、执行钱包和时间的已确认交易。'}
 if(!c.published||!c.linked||!c.action||!(c.published<=c.firstSeen&&c.firstSeen<c.deadline))return result
 for(const r of [...records].sort((a,b)=>a.time-b.time)){
   if((c.token&&r.token!==c.token)||r.sender!==c.actor||r.time<c.firstSeen)continue
   const fact=r.facts.find(f=>f.kind===c.kind&&f.direct&&(!c.until||f.until>=c.until)&&Number(f.amount)>0)
   if(!fact)continue
   try{if(parseUnits(fact.amount,r.decimals)<parseUnits(c.amount,r.decimals))continue}catch{continue}
   const status=r.time<=c.deadline?'按期完成':'逾期观察到匹配交易'
   return {...c,status,reason:fact.method+' · '+fact.amount+' · #'+r.height,txid:r.txid,criterion:'tx:'+r.txid,block:r.height,blockHash:r.blockHash}
 }
 return result
}
