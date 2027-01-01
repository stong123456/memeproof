import test from 'node:test'
import assert from 'node:assert/strict'
import {id,toBeHex,zeroPadValue} from 'ethers'
import {inspectTx,actionVerdict} from './actions.js'
import {normalizeX} from './xpublic.js'
import {parsePromises,observation} from './layer.js'
import {inbox} from './intelligence.js'
import {reputation} from './reputation.js'
import {route} from './http.js'
const addr=n=>toBeHex(n,20),word=n=>toBeHex(n,32)
const token=addr(1),actor=addr(2),pool=addr(3),quote=addr(4),zero=addr(0)
const source='https://x.com/sample/status/123456789012345'
const deadline='2027-01-03T00:00Z'
test('encoded X sources and action URL',()=>{
 assert.equal(normalizeX('http://'+encodeURIComponent(source)),source)
 assert.equal(route('GET','/action?q='+token+':'+word(1)).name,'action')
 assert.equal(route('GET','/action?q='+token+':'+actor).error,400)
})
test('receipts → attributed claims → reputation and alert',async()=>{
 const claims=[]
 for(const kind of ['销毁','锁仓','回购']){
 const txid=word(claims.length+1),blockHash=word(7)
 const log=(address,from,to)=>({address,topics:[id('Transfer(address,address,uint256)'),zeroPadValue(from,32),zeroPadValue(to,32)],data:word(100),transactionHash:txid,blockHash})
 const logs=kind==='销毁'?[log(token,actor,zero)]:kind==='锁仓'?[log(token,actor,pool)]:[log(token,pool,actor),log(quote,actor,pool),{...log(pool,actor,pool),topics:[id('Swap(address,uint256,uint256,uint256,uint256,address)'),word(2),word(2)],data:word(0)+word(100).slice(2)+word(100).slice(2)+word(0).slice(2)}]
 const rpc=async(m,p)=>{
 if(m==='eth_call'){
 const calls={'decimals()':0,'totalSupply()':p[1]==='0xf'?500:400,'token0()':1,'token1()':4,'beneficiary()':2,'token()':1,'releaseTime()':2000000000,'balanceOf(address)':100}
 const fn=Object.keys(calls).find(k=>p[0].data.startsWith(id(k).slice(0,10)))
 if(!fn)throw Error()
 return word(calls[fn])
 }
 return {eth_chainId:196,eth_blockNumber:40,eth_getTransactionReceipt:{transactionHash:txid,blockHash,status:'0x1',from:actor,blockNumber:'0x10',logs},eth_getBlockByNumber:{hash:blockHash,transactions:[txid],timestamp:1000}}[m]
 }
 const r=await inspectTx(token,txid,rpc)
 await assert.rejects(inspectTx(token,txid,async()=>1))
 await assert.rejects(inspectTx(token,word(99),rpc))
 const [c]=parsePromises('我们将'+kind+' 100 枚代币 钱包 '+actor+' 截止 '+deadline+(kind==='锁仓'?' 锁至 2028-01-01T00:00Z':''),source,true)
 Object.assign(c,{firstSeen:100,published:10,token})
 for(const extra of [{linked:false},{actor:pool},{amount:'101'},{firstSeen:1000001},{token:quote}])assert.equal(actionVerdict({...c,...extra},[r]).status,'待核实')
 const result=actionVerdict(c,[r])
 assert.equal(result.status,'按期完成')
 claims.push(result)
 }
 assert.equal(reputation({},claims).delivery,100)
 const body=observation({checked:1,claims:claims.map(c=>({...c,status:'待核实'}))},{checked:2,claims,source})
 assert.ok(inbox([{id:token}],[],[{mint:token,body}],3).some(e=>e.title.includes('按期完成')))
})
import {mechanism,fade} from './fee-flow.js'
test('fee flow samples stay independent of deadline delivery and alerts deduplicate',()=>{
 const records=[1,2,3].map(i=>({txid:word(i),height:i,time:i,blockHash:word(i+3),facts:[{kind:'手续费回购转黑洞',exact:i===1}]}))
 const claims=mechanism(records,[])
 const q={top10:30,holders:1000,liquidity:100000}
 const r=reputation(q,[...claims,...claims])
 assert.equal(r.mechanism,67)
 assert.equal(r.score,null)
 assert.equal(r.observedScore,Math.round(.4*r.structure+.6*67))
 assert.equal(reputation(q,claims.slice(1)).observedScore,null)
 const s={claims,records,checked:4}
 const a=observation(null,s)
 assert.equal(observation(a,s).events.length,a.events.length)
 assert.equal(inbox([{id:fade}],[],[{mint:fade,body:a}],5).filter(e=>e.title.includes('FADE')).length,3)
})
test('unattributed transfers never score and reconciled carry counts only once',()=>{
 const records=[1,2,3].map(i=>({txid:word(i),height:i,time:i,blockHash:word(i+3),facts:[{kind:'池内转黑洞',amount:'1'}]}))
 const q={top10:30,holders:1000,liquidity:100000}
 assert.equal(reputation(q,mechanism(records,[])).observedScore,null)
 for(const r of records)Object.assign(r.facts[0],{kind:'手续费回购转黑洞',reconciled:true,sourceTx:word(r.height+200)})
 const claims=mechanism(records,[])
 const result=reputation(q,claims)
 assert.equal(result.mechanism,100)
 assert.equal(result.score,null)
 assert.equal(result.carried,3)
 assert.equal(reputation(q,claims.map(c=>({...c,sourceTx:null}))).carried,0)
})
import {accountRoute} from './routes.js'
test('hook ledger fails closed when historical deltas mismatch',async()=>{
 const f={kind:'钩子回购转黑洞',amount:'2',gross:'0.1',input:'0.4'}
 const check=end=>accountRoute(f,token,[],'0x10',async(m,p)=>word(p[1]==='0xf'?500000000000000000n:end),18)
 assert.equal((await check(200000000000000000n)).accounted,true)
 assert.equal((await check(200000000000000001n)).accounted,undefined)
})
test('pool coverage stays separate from buyback and delivery',()=>{
 const q={top10:30,holders:1000,liquidity:100000}
 const records=[1,2,3].map(i=>({txid:word(i),height:i,time:i,blockHash:word(i+3),facts:[{kind:'池内转黑洞',amount:'1',accounted:i!==1}]}))
 const a=mechanism(records,[])
 const r=reputation(q,[...a,...a])
 assert.equal(r.transferScore,67)
 assert.equal(r.observedScore,null)
 assert.equal(r.score,null)
 assert.equal(reputation(q,a.slice(1)).transferScore,null)
})
test('pool reserve sync uses actual starting balance and requires exact closing balance',async()=>{
 const f={kind:'池内转黑洞',from:pool,amount:'10'}
 const logs=[{address:token,topics:[id('Transfer(address,address,uint256)'),zeroPadValue(pool,32),word(57005)],data:word(10)},{address:pool,data:word(91)+word(5).slice(2)}]
 const run=end=>accountRoute(f,token,logs,'0x10',async(_,p)=>p[0].data==='0x0902f1ac'?word(100)+word(5).slice(2):word(p[1]==='0xf'?101:end),0,0)
 assert.equal((await run(91)).accounted,true)
 assert.equal((await run(90)).accounted,undefined)
})
