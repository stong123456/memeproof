import {PROGRAM_ID,STREAM_STRUCT_OFFSETS,decodeStream} from '@streamflow/stream'
const tokenPrograms=['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
const stream=PROGRAM_ID.mainnet
const parsed={encoding:'jsonParsed',commitment:'finalized'}
const txConfig={...parsed,maxSupportedTransactionVersion:1}
const endpoint=process.env.SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com'
export async function call(method,params){
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(11000)})
 const j=await r.json()
 if(!r.ok||j.error||j.result==null)throw Error('节点未返回数据')
 return j.result
}
export function inspect(tx,id,creator,signature){
 if(!tx?.meta||tx.meta.err||tx.transaction.signatures[0]!==signature)return null
 const msg=tx.transaction.message
 const signed=msg.accountKeys.some(k=>k.pubkey===creator&&k.signer)
 const all=[...msg.instructions,...(tx.meta.innerInstructions||[]).flatMap(x=>x.instructions)]
 const pre=tx.meta.preTokenBalances||[],post=tx.meta.postTokenBalances||[]
 const relevant=[...pre,...post].filter(x=>x.mint===id)
 const sum=rows=>rows.filter(x=>x.owner===creator&&x.mint===id).reduce((n,x)=>n+BigInt(x.uiTokenAmount.amount),0n)
 const delta=sum(post)-sum(pre)
 const burns=[]
 for(const ix of all){
 const i=ix.parsed?.info
 if(!tokenPrograms.includes(ix.programId)||!['burn','burnChecked'].includes(ix.parsed?.type)||i?.mint!==id)continue
 const raw=i.amount??i.tokenAmount?.amount
 if(!/^\d+$/.test(raw)||BigInt(raw)<=0n)continue
 const src=pre.find(b=>b.mint===id&&msg.accountKeys[b.accountIndex]?.pubkey===i.account)
 burns.push({raw,owner:src?.owner,attributed:signed&&src?.owner===creator&&i.authority===creator})
 }
 const locker=all.some(ix=>ix.programId===stream)
 return {signature,time:tx.blockTime*1000,slot:tx.slot,signed,delta:String(delta),burns,locker,related:!!relevant.length||!!burns.length||msg.accountKeys.some(k=>k.pubkey===id)}
}
async function lockData(id,creator){
 const set=await call('getProgramAccounts',[stream,{commitment:'finalized',encoding:'base64',withContext:true,filters:[{dataSize:1104},{memcmp:{offset:STREAM_STRUCT_OFFSETS.mint,bytes:id}}]}])
 const rows=set.value.slice(0,12).map(x=>({address:x.pubkey,s:decodeStream(Buffer.from(x.account.data[0],'base64'))})).filter(x=>String(x.s.mint)===id)
 if(!rows.length)return {slot:set.context.slot,items:[],count:set.value.length}
 const vaults=await call('getMultipleAccounts',[rows.map(x=>String(x.s.escrowTokens)),{...parsed,minContextSlot:set.context.slot}])
 return {slot:vaults.context.slot,count:set.value.length,items:rows.map(({address,s},i)=>{
 const vault=vaults.value[i]?.data?.parsed?.info
 const amount=vault?.mint===id?vault.tokenAmount.amount:null
 const cliff=Number(s.cliff.toString())*1000
 const canceled=!s.canceledAt.isZero()
 const revocable=s.cancelableBySender||s.cancelableByRecipient
 const fromCreator=String(s.sender)===creator
 const pending=BigInt(s.depositedAmount.toString())-BigInt(s.withdrawnAmount.toString())
 const backed=!!amount&&pending>0n&&BigInt(amount)>=pending
 return {address,fromCreator,cliff,end:Number(s.end.toString())*1000,revocable,canceled,amount,deposit:s.depositedAmount.toString(),vault:String(s.escrowTokens),confirmed:backed&&!revocable&&!canceled&&s.withdrawnAmount.isZero()&&cliff>Date.now()}
 })}
}
export async function trace(id,creator,sig){
 const errors=[]
 const attempt=async(name,promise)=>{try{return await promise}catch{errors.push(name);return null}}
 const [acc,mint,locks,history]=await Promise.all([
 attempt('余额',call('getTokenAccountsByOwner',[creator,{mint:id},parsed])),
 attempt('供应量',call('getTokenSupply',[id,{commitment:'finalized'}])),
 attempt('Streamflow',lockData(id,creator)),
 attempt('钱包历史',call('getSignaturesForAddress',[creator,{limit:12,commitment:'finalized'}]))])
 const ids=sig?[sig]:(history||[]).filter(x=>!x.err).slice(0,4).map(x=>x.signature)
 const txs=[]
 const mintHistory=sig?[]:await attempt('代币交易',call('getSignaturesForAddress',[id,{limit:6,commitment:'finalized'}]))
 if(mintHistory)ids.push(...mintHistory.filter(x=>!x.err&&!ids.includes(x.signature)).slice(0,2).map(x=>x.signature))
 const lockerTx=new Map()
 if(!sig&&locks)for(const a of locks.items.filter(a=>a.fromCreator).slice(0,1)){
 const rows=await attempt('锁仓交易',call('getSignaturesForAddress',[a.address,{limit:8,commitment:'finalized'}]))
 const hash=rows?.filter(x=>!x.err).at(-1)?.signature
 if(hash){lockerTx.set(hash,a);if(!ids.includes(hash))ids.push(hash)}
 }
 for(const signature of ids){
 if(!sig&&txs.length>=3)await new Promise(resolve=>setTimeout(resolve,380))
 const tx=await attempt('交易解析',call('getTransaction',[signature,txConfig]))
 const item=inspect(tx,id,creator,signature)
 const lock=lockerTx.get(signature)
 if(item?.locker&&lock&&item.signed&&tx.transaction.message.accountKeys.some(k=>k.pubkey===lock.address)&&item.related)lock.transaction=signature
 if(item)txs.push(item)
 }
 return {creator,raw:acc?String(acc.value.reduce((n,x)=>n+BigInt(x.account.data.parsed.info.tokenAmount.amount),0n)):null,slot:acc?.context.slot,supply:mint?.value.amount,decimals:mint?.value.decimals??acc?.value[0]?.account.data.parsed.info.tokenAmount.decimals,locks,txs,errors:[...new Set(errors)],attempted:ids.length}
}
