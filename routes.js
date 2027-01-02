import {ledgerSwap,pairSwap} from './swap-paths.js'
import {launchDust} from './launch-dust.js'
import {runtimeProfile} from './fingerprint.js'
import {formatUnits,parseUnits} from 'ethers'
export const routers={
 "0x196fa5aabd4fae32be6adeddd9e69ee3a55138d9": "0x608618e0daa77f5ce18772eab3a8beac56def000",
 "0x69d144e18322b8e128c881f0947c76d4001fc9e9": "0xfc023f6351426e6ccd0927686dd4ecdf8d4b4b4b",
 "0x724fa9f30f7eb86dc7b2fa583f6b9d71f1423b2f": "0x222e0abaf41729d4257965026a201a3fa3f4a5c5",
 "0xae010fdb73227bf78be11504993e293c660e3915": "0xcc5c9c6b62c6b5d94c5ec67e121ce826c7bf5599",
 "0xae7bbb5ff13ec13b1ac98bb2879ff0bde2659fdb": "0x088c4fc78adbb448cba507d59f6df30ed8554bc5"
}
export const seeds={
  '0x196fa5aabd4fae32be6adeddd9e69ee3a55138d9':["0xe22d80dfbdcaa9665bff35fca10fcbd16d20f116d3a45a2d4b4abee50991161d","0xcba1501e763ffc9f8517aa051bb0aaec0606b5754476c988fae29ccaf170a0b2","0x1cf4ce75a7da5d1f190222460629c142dc240215452d388b71b45a075bc6f8bb"],
  '0x69d144e18322b8e128c881f0947c76d4001fc9e9':["0xda356d077039a03363c127a22ffbd485973dff4971bcaa6556d440e424c53beb","0xf2a73f1861bdc53cef2af870f97ca9f329dbea664101a460ae5097c95b3241dd","0x7179e88ee1bff365fe87505ba9b6525556834671f8dd0207bd0e293dfe8baf85"],
  '0x724fa9f30f7eb86dc7b2fa583f6b9d71f1423b2f':["0xeaf9eec0b99b397e46310e20e6f38034d8278263b1e5a75e27d7b783fb440ff3","0xe578cbcea0cf3c004fffc70832f186edc6ef08fb7812f45f59c9132e202a1b47"],
  '0xae010fdb73227bf78be11504993e293c660e3915':["0x4631bfaef295bfeede67f96b9640d4428aa5b6879231fbc465bb419464570f44","0x9d4cb5e8b6e6f265a4725a0ed632aa2f40b106ef4e7eecdd6ebbcfd291757265","0x51e9c5b1aefec95f21d423b2b08e1d71882a4f412d5c1681b278906d499803e2"],
  '0xae7bbb5ff13ec13b1ac98bb2879ff0bde2659fdb':["0x071dffb603cd8c2b7460f103aadb907fd28a1c47dbbf5d356ef231546a9bc4f2","0x5926bd00d61e9b15ee39fda3134bb9da927d69dcff92100e182e6a960a197a76"],
  "0x2d75a31e7aa5149b4fd9633472640c083629fade": [
    "0xd400895e4a0af25f5965d3b17464e64a27ad6d146f456813ff9e6c0cdae8a566",
    "0x34a4ab7125ee8e4b21eaa0710a29a9302053dbdea60537b7914dd607955c3ad7",
    "0xd93d88dd3367d42fde32094375ba7fe66d84514c39766a33ebdceec24959e871",
    "0x696d56ed7bdb6ed1d2397ae6274d634c2f396ba45b4fc1b2a3dd1d3781187402",
    "0x256e61c01992f1b882c08983ea6d76ccce98612636637431014c61f21d6f0fe8",
    "0xc1deb22097073a9b114e08bb61fd59f7499581f74cff1fa4ce72e34b25373bc9"
  ],
  "0x1540fda908099716b6225ebe977c74d93fc40100": [
    "0x8d92266f6e7896d55df87ee378d7333d5122562ddfa6d87bb80ae05a911dc0c5",
    "0x4e791d94159ad9e1dbfa24e83425fb96cf3161c2146b0f15034fe4533669f260",
    "0x130ba9f35ce212ec20762b23c121a53a234cd35eccc50be80cf43ef91dae96b9"
  ],
  "0xc32161dfd159739e44375388cb89af82f8d1bcfe": ["0xe0a4f1581b5de71910688b51e1958f83543f96f9307203bc844e72a69727124c","0x5a59d9f47a1d32f539e801612bebd98f29a5d8b1337e0d2468cc4a5603b1ff40",
    "0x6feada0be13eac0804e3cb61688c66c8d7260379437cec6b6d7bb04c62499bca"
  ],
  "0x7ad96ef5d96e6489bb503b7e7d5dc4041f3d0196": ["0xfb12e40aabc0a6c738b68c1895e7eb71b4f71104e5da2d846a1b70282d581a9c",
    "0xb31d8e058450bda65e7f7e3670aa5bb1bcc0e7bb402e12ca66ca81eb1a3be48c",
    "0xddaf9384d6c2b2f3363d86660222732eb09ccbee563f18df9a4a39919dcae422",
    "0xcabe6c0c81e57bec63a3da469b4516f906b00a1e95473f2b65b218100c9bfc01",
    "0xe94be8a9e5e2d5950893122e010cdce782336e80ed71203902db7f4d15f78d31"
  ],
  "0x49bd55f18672d97d571637df8a30da9623204b99": ["0xe0c6a645a8ccbf2ceacdf8ecf76e08d611cd66e50a56a464f380c5d448e17b73","0x282dbd2f8919bc09fe47155596994ec10f3dd9adcf212d3f5d3f9173e94a6221",
    "0x9cd2c907e703e079613c50ef01f632f5005caa54be4f47465659fc5a26297679"
  ],
  "0x7c0b40c4ebb4ae4dab7b82f2173cd90ff6666666": ["0xb0cc288616fe9a25221b26cb3aceeddf1e8bda6391c1a0c267df3daafdba551d","0xa3ba1f860d1e459e64d49225bd735c859af5292bfb111c0d28a6b5e67d84879a",
    "0xad2c22f7b076cc3d99c255b955cce8e4f23c48c9d0ebf247d10a462ca8cdff31"
  ],
  "0x8d03584c698edd8bb9e53491158dbfe328460838": ["0x9bd2b44650a024bb80d197e798c903406ef26d516ddddb8cf0a2ddf0e3abbbe0","0xf8f63000c003fcf3ca1d49aec3f467c11545955ace615ab2ba63dcc5a5eb430e",
    "0xee22d1303a6ede966a4447a18ea7902c8de5b305a99f5ead2fb4d47db3616fc4"
  ]
}
const sources={
 "0x404ecbc6d72890b056588a37d8bb9edaa06585a7b1fdc7106cbcfed99698ccd8":"0xe0801933ef9fccdc9b92fa67078dee4e399ad715ed3d5b19704db19ba03ce138",
  "0xd400895e4a0af25f5965d3b17464e64a27ad6d146f456813ff9e6c0cdae8a566": "0x7e4d9e66a76fd476728cc6f66fb29ff9d54ffa59527908e7313c0cf00cd05cc1",
  "0x34a4ab7125ee8e4b21eaa0710a29a9302053dbdea60537b7914dd607955c3ad7": "0xa89c88ce5f4420bc34374197ac0874d589f030e5634220a67a71af466b92e28e",
  "0xd93d88dd3367d42fde32094375ba7fe66d84514c39766a33ebdceec24959e871": "0xd95f7432d3f3b103f1f8d6edd72648ee4c5aab0425a2ebe3a20aee1e23649eb1",
  "0x256e61c01992f1b882c08983ea6d76ccce98612636637431014c61f21d6f0fe8": "0xc3811eb52bc7908902d9ef4b3ac41affa157560ea825f45020ef0d87a34d26b9"
}
const pad=a=>'0x'+a.slice(2).padStart(64,'0')
const zero=pad('0x0'),dead=pad('0xdead')
const manager='0x360e68faccca8ca495c1b759fd9eee466db9fb32'
const swap='0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f'
const transfer='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const credit='0x1b3d7edb2e9c0b0e7c525b20aaaef0f5940d2ed71663c7d39266ecafac728859'
const words=l=>l?.data&&/^0x(?:[a-f0-9]{64})+$/.test(l.data)?l.data.slice(2).match(/.{64}/g).map(w=>BigInt('0x'+w)):[]
const hex=n=>'0x'+n.toString(16)
const ctrl='0xbc051a13ed3f8a45c85d4fca5a06bba63114d6db'
export async function reconcile(f,tx,height,rpc){
 if(f.exact)return f
 const gap=parseUnits(f.input,18)-parseUnits(f.allocated,18)
 if(gap<=0n)return f
 const topic='0x22514265b5fb0bd8542ba18da00ccde26bf6b9c32d210330f08c9fc11307884b'
 const balance=async h=>{const b=await rpc('eth_getBalance',[ctrl,hex(h)]);if(!/^0x[a-f0-9]+$/.test(b))throw Error();return BigInt(b)}
 let src=sources[tx]
 if(!src){
  for(const offset of [0,100,200]){
   const logs=await rpc('eth_getLogs',[{address:ctrl,topics:[topic,zero],fromBlock:hex(height-offset-100),toBlock:hex(height-offset-1)}])
   src=logs.find(l=>!l.removed&&words(l)[0]===gap)?.transactionHash
   if(src)break
  }
 }
 if(!src)return f
 const r=await rpc('eth_getTransactionReceipt',[src])
 const n=Number(r.blockNumber)
 if(r.status!=='0x1'||r.transactionHash!==src||r.to!==ctrl||!(n<height))return f
 const [b,pre,post,start,end]=await Promise.all([rpc('eth_getBlockByNumber',[r.blockNumber,false]),balance(n-1),balance(n),balance(height-1),balance(height)])
 if(b.hash!==r.blockHash||!b.transactions.includes(src)||pre!==0n||post!==gap||start!==gap||end!==0n)return f
 const logs=r.logs.filter(l=>l.blockHash===b.hash&&l.transactionHash===src&&!l.removed)
 const [a,x,y]=words(logs.find(l=>l.address===ctrl&&l.topics[0]===topic&&l.topics[1]===zero))
 const [currency,total]=words(logs.find(l=>l.address==='0x76cf0d15aab6776f18df66bc2a620f3b0323691e'&&l.topics[0]==='0x1aeeb3a81f4213dd4ab85ce98bab3619f506ad776875b1361d275055156842f5'&&l.topics[1]===pad(ctrl)))
 if(a!==gap||currency!==0n||total!==a+x+y)return f
 return {...f,reconciled:true,sourceTx:src,sourceBlock:n,carry:formatUnits(gap,18),method:'早期分配 #'+n+' 留存 '+formatUnits(gap,18)+' OKB，与回购前余额及本次差额一致，回购区块结束余额为零。按区块净额核对，未追踪区块内所有内部调用。'}
}
export function detect(token,logs,decimals,profile){
 const burns=logs.filter(l=>l.address===token&&l.topics[0]===transfer&&l.topics[2]===dead&&l.topics.length===3&&words(l).length===1)
 if(burns.length!==1)return
 const burn=burns[0],out=words(burn)[0],from='0x'+burn.topics[1].slice(-40)
 if(!out)return
 const base={amount:formatUnits(out,decimals),from,to:'0x'+dead.slice(-40),direct:false}
 const find=(address,event,test=()=>true)=>logs.find(l=>l.address===address&&l.topics[0]===event&&test(l))
 const extra=from===manager?ledgerSwap(token,logs,burn):pairSwap(token,logs,burn)
 if(extra)return {...base,...extra}
 if(from!==manager){
  if(launchDust(token,logs,burn))return {...base,accounted:true,kind:'建池余量转黑洞',method:'发行量、建池转入和余量相符，仅为建池余量，不计回购或主动销毁。'}
  const sync=logs[logs.indexOf(burn)+1]
  if(sync?.address===from&&sync.topics[0]==='0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1'&&words(sync).length===2)
    return {...base,kind:'池内转黑洞',method:'转出后紧接同地址储备同步，未证明回购。'}
  return
 }
 const s=find(manager,swap,l=>words(l)[1]===out&&words(l).length===6&&logs.indexOf(l)<logs.indexOf(burn))
 if(s){
  const cost=-BigInt.asIntN(256,words(s)[0])
  if(cost<=0n)return
  const hook='0x191de0cb778aa85c35af385e1fe0ac82bdf6eacc',pool=s.topics[1]
  const end=find(hook,'0xbca4fa2181041fcf5d4ba2e2807c8cff4fb6ce00a44ebe11fac503bffa6ea221',l=>l.topics[1]===pool&&l.topics[2]===pad(token))
  const fee=find(hook,'0x47fe458ab7a44e2b9390968dbfe80eecf5d4a91df15ef6cb3433b8d66216eb35',l=>l.topics[1]===pool)
  const [gross,...parts]=words(fee)
  const entry=(a,b,n)=>find(manager,credit,l=>l.topics[1]===a&&l.topics[2]===b&&l.topics[3]===zero&&words(l)[0]===BigInt(hook)&&words(l)[1]===n)
  if(s.topics[2]===pad(hook)&&words(end)[0]===cost&&words(end)[1]===out&&words(end)[3]===BigInt(hook)&&gross>0n&&parts.length===4&&parts.reduce((a,b)=>a+b,0n)===gross&&entry(zero,pad(hook),gross)&&entry(pad(hook),zero,cost))
   return {...base,kind:'钩子回购转黑洞',gross:formatUnits(gross,18),input:formatUnits(cost,18),method:'同池手续费分配、钩子扣账、兑换和转黑洞金额已核对。扣账可能来自累计余额，未验证各期归属。'}
  if(!fee&&end&&words(end).length===4&&words(end)[0]===cost&&words(end)[1]===out&&words(end)[2]>0n&&s.topics[2]===pad('0x9f18bd3e8d923454d23692cfc0a1065e7814e3ac')){
    const debit=cost+words(end)[2]
    if(entry(pad(hook),zero,debit)&&debit/100n===words(end)[2]&&logs.indexOf(s)<logs.indexOf(end))return {...base,kind:'钩子回购转黑洞',executor:hook,input:formatUnits(debit,18),gross:'0',method:'钩子扣账等于净兑换额及费用，兑换所得全部转入黑洞。未确认收入批次。'}
  }
  const h=profile?.tradeHook||'0xe6962a9523ae386c231b195892f0c6cd478ae8ec',router=profile?.router||routers[token]||'0xd8add5a1efd70607543d5df52eda2161d33f353e'
  const trade=find(h,'0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec',l=>l.topics[1]===pad(token))
  const [actor,side,input,bought,a,b]=words(trade)
  const final=find(router,'0xcc9fb7682a64c3b74bb456f1c50559e6cd256a523872d739d52334f81b711b23',l=>l.topics[1]===pad(token)&&l.topics[2]===zero)
  if(actor===BigInt(router)&&side===1n&&bought===out&&input===cost+a+b&&s.topics[2]===pad(router)&&words(final)[0]===input&&words(final)[1]===out)
   return {...base,profile,kind:'路由回购转黑洞',input:formatUnits(input,18),method:'路由支出与净兑换额、两项费用合计一致，兑换所得等量转入黑洞。未核实上游资金来源。'}
  return {...base,kind:'兑换后转黑洞',method:'兑换输出与转黑洞数量相符，未核实发起方及回购用途。'}
 }
 const hook='0xf7f1e3c61d1e1cbd513628689498353c693a03a0'
 const withheld=find(hook,'0x4e45da441832cf53bdaa69235704fc0575e68210f459ee1562911024b12967d5',l=>l.topics[1]===dead&&l.topics[2]===pad(token))
 const cut=words(withheld)[0]
 if(cut>0n&&find(manager,credit,l=>l.topics[1]===zero&&l.topics[2]===pad(hook)&&l.topics[3]===pad(token)&&words(l)[1]===cut)&&find(manager,swap,l=>words(l)[1]===cut+out&&BigInt.asIntN(256,words(l)[0])<0n&&logs.indexOf(l)<logs.indexOf(burn)))
   return {...base,kind:'兑换净额转黑洞',method:'兑换输出扣除钩子留存后与转入黑洞数量一致，未确认付款人归属。'}
 if(find(manager,credit,l=>l.topics[1]===pad(hook)&&l.topics[2]===zero&&l.topics[3]===pad(token)&&words(l)[1]===out)&&find(hook,'0x913c992353dc81b7a8ba31496c484e9b6306bd2f6c509a649a38fdf5e1c953b2',l=>l.topics[1]===dead&&l.topics[2]===pad(token)&&words(l)[0]===out))
 return {...base,kind:'钩子转黑洞',method:'钩子代币扣账与转黑洞金额一致，未发现对应回购兑换。'}
}

export async function accountRoute(f,token,logs,height,rpc,decimals,pairIndex){
 const before=hex(Number(height)-1)
 const call=async(to,data,h)=>{
   const v=await rpc('eth_call',[{to,data},h])
   if(!/^0x(?:[a-f0-9]{64})+$/.test(v))throw Error('invalid balance')
   return BigInt(v.slice(0,66))
 }
 const fmt=n=>formatUnits(n,18)
 const burn=parseUnits(f.amount,decimals)
 if(f.kind==='交易池兑换转黑洞'){
   if(pairIndex!==f.pairIndex)return f
   const balance=(addr,h)=>call(token,'0x70a08231'+pad(addr).slice(2),h)
   const [a,b,x,y]=await Promise.all([balance(f.from,before),balance(f.from,height),balance(f.to,before),balance(f.to,height)])
   if(a-b!==burn||b!==BigInt(f.reserve)||y-x!==burn)return f
   return {...f,accounted:true,method:f.method+' 已核对付款、储备同步和区块前后池与黑洞余额。'}
 }
 if(['钩子转黑洞','兑换净额转黑洞'].includes(f.kind)){
   const balance=h=>call(token,'0x70a08231'+dead.slice(2),h)
   const [a,b]=await Promise.all([balance(before),balance(height)])
   if(b-a===burn)return {...f,accounted:true,method:f.method+' 已核对区块前后黑洞余额净增量。'}
 }
 if(f.kind==='钩子回购转黑洞'||f.kind==='钩子转黑洞'){
   const buy=!!f.input
   const hook=f.executor||(buy?'0x191de0cb778aa85c35af385e1fe0ac82bdf6eacc':'0xf7f1e3c61d1e1cbd513628689498353c693a03a0')
   const currency=buy?zero:pad(token)
   const data='0x00fdd58e'+pad(hook).slice(2)+currency.slice(2)
   const [start,end]=await Promise.all([before,height].map(h=>call(manager,data,h)))
   const incoming=buy?parseUnits(f.gross,18):0n
   const spent=buy?parseUnits(f.input,18):burn
   if(start+incoming!==end+spent)return f
   const net=spent>incoming?spent-incoming:0n
   return {...f,accounted:true,method:f.executor&&buy?'已核对钩子期初、期末余额与本笔扣账，兑换输出与黑洞到账一致。未确认收入所属批次。':buy?
    '钩子 OKB 账本 · 期初 '+fmt(start)+' + 手续费入账 '+fmt(incoming)+' − 回购扣账 '+fmt(spent)+' = 期末 '+fmt(end)+'。净动用存量 '+fmt(net)+' OKB。手续费含多个分配项，无法区分具体批次。':
    '钩子代币账本 · 期初 '+formatUnits(start,decimals)+' − 转入黑洞 '+f.amount+' = 期末 '+formatUnits(end,decimals)+'。未发现同笔回购。'}
 }
 if(f.kind==='兑换后转黑洞'){
   const burnLog=logs.find(l=>l.address===token&&l.topics[0]===transfer&&l.topics[2]===dead)
   const tx=await rpc('eth_getTransactionByHash',[burnLog.transactionHash])
   const router='0x2327efd99f1cb2a20e534563fc3c8034f7a6cff1'
   if(tx?.hash!==burnLog.transactionHash||tx.blockHash!==burnLog.blockHash||tx.to!==router||!/^0xc2019d42[a-f0-9]{320}$/.test(tx.input))return f
   const [asset,paid,min,to]=words({data:'0x'+tx.input.slice(10)})
   const swaps=logs.filter(l=>l.address===manager&&l.topics[0]===swap&&l.topics[2]===pad(router))
   if(swaps.length!==1)return f
   const swapLog=swaps[0]
   if(token===ixToken&&swapLog.topics[1]!=='0x6779430ea2298fe578833d37a22957a817da2792afe56509f25e06ef3ea1ff9d')return f
   const trade=logs.find(l=>l.address==='0xe6962a9523ae386c231b195892f0c6cd478ae8ec'&&l.topics[0]==='0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec'&&l.topics[1]===pad(token)&&l.topics[2]===pad(tx.from))
   const [actor,side,input,amount,a,b]=words(trade)
   const [delta,out]=words(swapLog)
   if(actor!==BigInt(router)||asset!==BigInt(token)||side!==1n||to!==BigInt(dead)||min>burn||burn!==out||out!==amount||!paid||paid!==BigInt(tx.value)||paid!==input||paid!==a+b-BigInt.asIntN(256,delta))return f
   const profile=await runtimeProfile(f.kind,height,rpc)
   if(!profile)return f
   f={...f,profile}
   const auth=token===ixToken?await attestIssuer(tx,rpc).catch(()=>null):null
   if(auth)return {...f,...auth,kind:'发行钱包回购转黑洞',input:fmt(paid),method:'付款地址 '+tx.from+' 与创建交易发起人及发行事件记录一致。'+(auth.feeTx?'该地址此前领取 '+auth.claimed+' OKB，已核对扣除网络费后的余额变化。':'此前的费用领取暂未核实。')+'余额混用，不能据此确认资金批次、控制人或 0.4% 承诺兑现。'}
   return {...f,accounted:true,walletPaid:fmt(paid),method:'钱包 '+tx.from+' 支付 '+fmt(paid)+' OKB，净兑换与费用合计一致，所得直接转入黑洞。未验证项目方身份及手续费归属。'}
 }
 if(f.kind==='路由回购转黑洞'&&(!routers[token]||f.profile)){
   const router=f.profile?.router||'0xd8add5a1efd70607543d5df52eda2161d33f353e'
   const payout=logs.find(l=>l.topics[0]==='0xc88f1e4cad1514f16b46aeaa6ef6fa1a891a616cc15abcf169d384ee028f19ff'&&l.topics[2]===pad(router)&&l.topics[3]===pad(router))
   if(!payout)return f
   const vault=payout.address
   if(!f.profile&&vault!=='0x13c3a0a8493c02fc5a592330025b0af7d62a0a84')return f
   const a=logs.find(l=>l.address===(f.profile?.tradeHook||'0xe6962a9523ae386c231b195892f0c6cd478ae8ec')&&l.topics[0]==='0x7c3342e42617562e39a7e6b635c6f1113d521f93db678f79b2573ab6ab506e41'&&l.topics[1]===pad(token)&&l.topics[2]===pad(vault)&&l.topics[3]===zero)
   const b=logs.find(l=>l.address===vault&&l.topics[0]==='0xc88f1e4cad1514f16b46aeaa6ef6fa1a891a616cc15abcf169d384ee028f19ff'&&l.topics[1]===zero&&l.topics[2]===pad(router)&&l.topics[3]===pad(router))
   const amount=parseUnits(f.input,18)
   const [recipient,total]=words(a)
   if(recipient!==BigInt(vault)||words(b)[0]!==amount||!total||amount>total||logs.indexOf(a)>=logs.indexOf(b))return f
   if(!logs.some(l=>l.address===manager&&l.topics[0]===credit&&l.topics[1]===pad(a.address)&&l.topics[2]===zero&&l.topics[3]===zero&&words(l)[1]===total))return f
   return {...f,accounted:true,allocated:f.input,method:'同笔结算 '+fmt(total)+' OKB，分配合约记录的路由领取额 '+f.input+' OKB 与回购支出一致。兑换输出已等量转入黑洞。未确认固定分配比例。'}
 }
 if(f.kind==='池内转黑洞'&&[0,1].includes(pairIndex)){
   const balance=h=>call(token,'0x70a08231'+pad(f.from).slice(2),h)
   const [start,end,reserves]=await Promise.all([balance(before),balance(height),rpc('eth_call',[{to:f.from,data:'0x0902f1ac'},before])])
   const prev=words({data:reserves})[pairIndex]
   const at=logs.findIndex(l=>l.address===token&&l.topics[0]===transfer&&l.topics[2]===dead)
   const sync=words(logs[at+1])[pairIndex]
   const changes=logs.filter(l=>l.address===token&&l.topics.length===3&&l.topics[0]===transfer)
   const delta=changes.reduce((n,l)=>n+((l.topics[2]===pad(f.from)?1n:0n)-(l.topics[1]===pad(f.from)?1n:0n))*words(l)[0],0n)
   if(prev==null||sync==null||start-sync!==burn||start+delta!==end||at!==logs.indexOf(changes[0]))return f
   return {...f,accounted:true,method:'池期初实际余额 '+formatUnits(start,decimals)+'，上次记录储备 '+formatUnits(prev,decimals)+'。转出后同步储备 '+formatUnits(sync,decimals)+'，实际余额减少量与黑洞转入一致。已核对同笔其他进出及区块前后池余额。没有回购证明。'}
 }
 return f
}

const launch='0x29c96f6ae5c18e9141043405b950911eea940b31ca9161fc9feb8ca6dd963ef1'
const ixIssuer='0x9d3a623954f5590232deb5bae565a6b5ec1a107e'
const ixToken='0x8d03584c698edd8bb9e53491158dbfe328460838'
async function canonical(tx,rpc){
 const r=await rpc('eth_getTransactionReceipt',[tx])
 if(r?.status!=='0x1'||r.transactionHash!==tx||r.from!==ixIssuer)throw Error('issuer')
 const b=await rpc('eth_getBlockByNumber',[r.blockNumber,false])
 if(b.hash!==r.blockHash||!b.transactions.includes(tx))throw Error('block')
 return {...r,logs:r.logs.filter(l=>!l.removed&&l.transactionHash===tx&&l.blockHash===b.hash)}
}
export async function attestIssuer(tx,rpc){
 if(tx.from!==ixIssuer)return
 const r=await canonical(launch,rpc)
 if(r.to!=='0xd8661274b6b7e4c576a18cbd797f7727d73608e4'||Number(r.blockNumber)>=Number(tx.blockNumber))return
 const feeContract='0xe6962a9523ae386c231b195892f0c6cd478ae8ec'
 const launchEvent=r.logs.find(l=>l.address===r.to&&l.topics[0]==='0x007b16cc82f94a7dc872a4114e53c6806206408caa86a6a0f7ce9dff1ba06000'&&l.topics[1]===pad(ixToken)&&l.topics[2]===pad(ixIssuer))
 if(words(launchEvent)[1]!==BigInt(ixIssuer)||!r.logs.some(l=>l.address===ixToken&&l.topics[0]===transfer&&l.topics[1]===zero&&l.topics[2]===pad(feeContract)))return
 const identity={issuer:ixIssuer,launch}
 try{
  const topic='0x7c3342e42617562e39a7e6b635c6f1113d521f93db678f79b2573ab6ab506e41'
  const height=Number(tx.blockNumber)
  const hits=await rpc('eth_getLogs',[{address:feeContract,topics:[topic,pad(ixToken),pad(ixIssuer),zero],fromBlock:hex(height-100),toBlock:hex(height-1)}])
  const last=hits.filter(l=>!l.removed).sort((a,b)=>Number(b.blockNumber)-Number(a.blockNumber))[0]
  if(!last)return identity
  const fee=await canonical(last.transactionHash,rpc)
  if(fee.to!==feeContract||Number(fee.blockNumber)>=height)return identity
  const event=fee.logs.find(l=>l.address===feeContract&&l.topics[0]===topic&&l.topics[1]===pad(ixToken)&&l.topics[2]===pad(ixIssuer)&&l.topics[3]===zero)
  const [recipient,amount]=words(event)
  if(recipient!==BigInt(ixIssuer)||!(amount>0n)||!fee.logs.some(l=>l.address===manager&&l.topics[0]===credit&&l.topics[1]===pad(feeContract)&&l.topics[2]===zero&&l.topics[3]===zero&&words(l)[1]===amount))return identity
  const [start,end]=await Promise.all([hex(Number(fee.blockNumber)-1),fee.blockNumber].map(h=>rpc('eth_getBalance',[ixIssuer,h])))
  if(BigInt(end)-BigInt(start)+BigInt(fee.gasUsed)*BigInt(fee.effectiveGasPrice)+BigInt(fee.l1Fee||0)!==amount)return identity
  return {...identity,feeTx:fee.transactionHash,claimed:formatUnits(amount,18)}
 }catch{return identity}
}
