import {formatUnits} from 'ethers'
export const ixg='0x8d03584c698edd8bb9e53491158dbfe328460838'
const factory='0xe6962a9523ae386c231b195892f0c6cd478ae8ec'
const trade='0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec'
const issuer='0x9d3a623954f5590232deb5bae565a6b5ec1a107e'
const fee='0x7c3342e42617562e39a7e6b635c6f1113d521f93db678f79b2573ab6ab506e41'
const router='0x2327efd99f1cb2a20e534563fc3c8034f7a6cff1'
const pad=a=>'0x'+a.slice(2).padStart(64,'0')
const hex=n=>'0x'+n.toString(16)
const zero=pad('0x0')
const word=s=>s.slice(2).match(/.{64}/g)?.map(w=>BigInt('0x'+w))||[]
export async function measure(logs,rpc){
 let volume=0n,fees=0n,paid=0n,trades=0,buys=0,claimed=0n
 const seen=new Set()
 for(const l of logs){
  if(l.removed||l.address!==factory||l.topics[1]!==pad(ixg))throw Error('range mismatch')
  const key=l.transactionHash+':'+l.logIndex
  if(seen.has(key))continue
  seen.add(key)
  if(l.topics[0]===fee&&l.topics[2]===pad(issuer)&&l.topics[3]===zero){claimed+=word(l.data)[1];continue}
  if(l.topics[0]!==trade)continue
  const [actor,side,amount,out,a,b]=word(l.data)
  const gross=side===1n?amount:amount+a+b
  const diff=(a+b)*100n-gross*3n
  if(![0n,1n].includes(side)||!gross||diff>200n||diff< -200n)throw Error('unexpected fee schedule')
  trades++;volume+=gross;fees+=a+b
  if(side!==1n||actor!==BigInt(router)||l.topics[2]!==pad(issuer))continue
  const [tx,r]=await Promise.all([rpc('eth_getTransactionByHash',[l.transactionHash]),rpc('eth_getTransactionReceipt',[l.transactionHash])])
  if(!tx||!r||tx.hash!==l.transactionHash||tx.blockHash!==l.blockHash||r.blockHash!==l.blockHash||r.transactionHash!==tx.hash||r.status!=='0x1')throw Error('receipt unavailable')
  if(tx.from!==issuer||tx.to!==router||!tx.input.startsWith('0xc2019d42')||BigInt(tx.value)!==amount)continue
  const args=word('0x'+tx.input.slice(10))
  if(args[0]!==BigInt(ixg)||args[3]!==57005n)continue
  if(!r.logs.some(m=>!m.removed&&m.address===ixg&&m.topics[0]==='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'&&m.topics[1]===pad('0x360e68faccca8ca495c1b759fd9eee466db9fb32')&&m.topics[2]===pad('0xdead')&&BigInt(m.data)===out))throw Error('missing matching transfer')
  paid+=amount;buys++
 }
 return [volume.toString(),fees.toString(),paid.toString(),trades,buys,claimed.toString()]
}
export async function extendIXG(pool,rpc,head){
 let lo=Number((await pool.query('select coalesce(max(hi)+1,79902145) lo from mp.ixg_windows')).rows[0].lo)
 for(let i=0;i<12&&lo<=head;i++,lo+=100){
  const hi=Math.min(head,lo+99)
  const logs=await rpc('eth_getLogs',[{address:factory,topics:[null,pad(ixg)],fromBlock:hex(lo),toBlock:hex(hi)}])
  const values=await measure(logs,rpc)
  await pool.query('insert into mp.ixg_windows values($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing',[lo,hi,...values])
 }
}
export async function ixgReport(pool){
 const {rows:[r]}=await pool.query('select min(lo) lo,max(hi) hi,sum(volume) v,sum(paid) p,sum(fees) f,sum(trades) n,sum(buys) b,sum(claimed) c from mp.ixg_windows')
 if(!r.v||BigInt(r.v)===0n)return null
 const fmt=n=>formatUnits(BigInt(n),18)
 return {start:r.lo,end:r.hi,volume:fmt(r.v),paid:fmt(r.p),fees:fmt(r.f),claimed:fmt(r.c),trades:r.n,buys:r.b,target:fmt(BigInt(r.v)/250n),ratio:Number(BigInt(r.p)*100000000n/BigInt(r.v))/1000000,met:BigInt(r.p)*250n>=BigInt(r.v)}
}
