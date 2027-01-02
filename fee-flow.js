import {formatUnits} from 'ethers'
export const fade='0x2d75a31e7aa5149b4fd9633472640c083629fade'
const pool='0x14b2df98c54697444f357ee79a5e49eba6e6c64ea5f67b67ec6a0c6d8fe1b1e3'
const zero='0x'+'0'.repeat(64)
const pad=a=>'0x'+a.slice(2).padStart(64,'0')
const sequence=[
 [
  "0x76cf0d15aab6776f18df66bc2a620f3b0323691e",
  "0x1aeeb3a81f4213dd4ab85ce98bab3619f506ad776875b1361d275055156842f5"
 ],
 [
  "0xbc051a13ed3f8a45c85d4fca5a06bba63114d6db",
  "0x22514265b5fb0bd8542ba18da00ccde26bf6b9c32d210330f08c9fc11307884b"
 ],
 [
  "0x360e68faccca8ca495c1b759fd9eee466db9fb32",
  "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f"
 ],
 [
  "0xba0bc2212d7859145ce1cab5afb381a7aecc68cc",
  "0x468b7e1c0d3f267a9c8e9e40df759cb304c1f1e64162602b7f4c48c805d75aeb"
 ],
 [
  "0x2d75a31e7aa5149b4fd9633472640c083629fade",
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
 ],
 [
  "0x2d75a31e7aa5149b4fd9633472640c083629fade",
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
 ],
 [
  "0xb09c11ac6dd6b002ea074b8674395d2830e21071",
  "0x535a529633f76137bf6356917787e0ec6e21f97287c80b55891abb8fbd448538"
 ],
 [
  "0xbc051a13ed3f8a45c85d4fca5a06bba63114d6db",
  "0xcc9fb7682a64c3b74bb456f1c50559e6cd256a523872d739d52334f81b711b23"
 ]
]
const controller=sequence[7][0]
const sink=pad('0xdead')
export function feeFlow(token,logs){
 if(token!==fade)return
 let i=0
 const steps=[]
 for(const l of logs){
  if(l.address===sequence[i][0]&&l.topics[0]===sequence[i][1]){
    steps.push(l)
    if(++i===sequence.length)break
  }
 }
 if(i!==sequence.length)return
 const [collect,split,swap,trade,received,burn,router,final]=steps
 if(collect.topics[1]!==pad(controller)||split.topics[1]!==zero||swap.topics[1]!==pool||trade.topics[1]!==pad(token)||
 received.topics[1]!==pad(swap.address)||received.topics[2]!==pad(router.address)||burn.topics[1]!==received.topics[2]||burn.topics[2]!==sink||
 [router,final].some(l=>l.topics[1]!==pad(token)||l.topics[2]!==zero)||router.data!==final.data||received.data!==burn.data)return
 const sizes=[2,3,6,5,1,1,2,2]
 if(steps.some((l,j)=>!/^0x[0-9a-f]+$/.test(l.data)||l.data.length!==sizes[j]*64+2))return
 const words=l=>l.data.slice(2).match(/.{64}/g).map(w=>BigInt('0x'+w))
 const extra=logs.filter(l=>l.address==='0x706abf73bfed7f6ed59250a2b0496af3f9f4215d'&&l.topics[0]===sequence[0][1]&&l.topics[1]===pad(controller))
 if(extra.length>1)return
 let native=0n
 if(extra.length){
  const l=extra[0]
  if(logs.indexOf(l)>=logs.indexOf(split)||!/^0x[a-f0-9]{128}$/.test(l.data)||words(l)[1]!==0n)return
  native=words(l)[0]
 }
 const [currency,gross]=words(collect),[budget,x,y]=words(split),[input,out]=words(final)
 const [side,paid,bought,fee]=words(trade),[delta,receivedRaw]=words(swap)
 if(currency>0n&&!logs.some(l=>l.address===swap.address&&l.topics[0]==='0x1b3d7edb2e9c0b0e7c525b20aaaef0f5940d2ed71663c7d39266ecafac728859'&&l.topics[1]===pad(trade.address)&&l.topics[2]===zero&&l.topics[3]===zero&&words(l)[1]===gross&&logs.indexOf(l)<logs.indexOf(collect)))return
 if(budget<=0n||currency+gross+native!==budget+x+y||side!==1n||input!==paid||input<=fee||fee!==input/100n||
 BigInt.asIntN(256,delta)!==fee-input||receivedRaw!==out||bought!==out||out!==BigInt(burn.data)||out===0n)return
 return {kind:'手续费回购转黑洞',from:router.address,to:'0x'+sink.slice(-40),amount:formatUnits(out,18),input:formatUnits(input,18),allocated:formatUnits(budget,18),exact:budget===input,direct:false,
 method:'同笔费用分配、兑换与等量转入黑洞已核对。'+(budget===input?'本次分配与回购支出一致。':'本次分配与回购支出不同，余额来源未核实。')+'不证明总供应下降。'}
}
export async function feeHashes(state,rpc){
 const end=state.height,hex=n=>'0x'+n.toString(16)
 const parts=await Promise.all([0,100,200].map(offset=>rpc('eth_getLogs',[{address:controller,topics:[sequence[7][1],pad(fade)],fromBlock:hex(end-offset-99),toBlock:hex(end-offset)}]).catch(()=>[])))
 return parts.flat().filter(l=>!l.removed).map(l=>l.transactionHash).reverse().slice(0,3)
}
export function mechanism(records,old,token=fade){
 const prior=new Map(old.filter(c=>c.mechanism&&c.token===token).map(c=>[c.txid,c]))
 for(const r of records){
   if(r.token&&r.token!==token)continue
   const f=r.facts.find(f=>f.kind.endsWith('转黑洞'))
   if(!f)continue
   const buyback=['发行钱包回购转黑洞','手续费回购转黑洞','钩子回购转黑洞','路由回购转黑洞'].includes(f.kind)
   const prev=prior.get(r.txid)
   if(prev?.feeTx&&!f.feeTx&&prev.blockHash===r.blockHash)continue
   if(prev?.accounted&&!f.issuer&&!f.accounted&&prev.blockHash===r.blockHash)continue
   if(prev?.reconciled&&!f.reconciled&&prev.blockHash===r.blockHash)continue
   const quote=(f.allocated?'分配 '+f.allocated+' OKB · ':'')+(f.input?'支出 '+f.input+' OKB · ':'')+(buyback?'回购并':'')+'转入黑洞 '+f.amount+(token===fade?' FADE':' 枚')
   prior.set(r.txid,{token,kind:f.kind,mechanism:true,buyback,accounted:f.accounted,allocated:f.allocated,amount:f.amount,input:f.input,walletPaid:f.walletPaid,profile:f.profile,checkedPath:4,issuer:f.issuer,launch:f.launch,feeTx:f.feeTx,claimed:f.claimed,txid:r.txid,block:r.height,blockHash:r.blockHash,at:r.time,exact:f.exact,reconciled:f.reconciled,sourceTx:f.sourceTx,
    source:'https://www.oklink.com/x-layer/tx/'+r.txid,status:buyback?'链路已核实':'仅转入已核实',quote,reason:f.method})
 }
 return [...prior.values()].sort((a,b)=>b.block-a.block).slice(0,12)
}
