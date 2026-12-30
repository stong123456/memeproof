import {register,activity} from './watchdb.js'
import {announcements} from './announcements.js'
import {trace} from './trace.js'
import {seal} from './seal.js'
import {fromPage} from './collector.js'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,writeFileSync} from 'node:fs'
const pending=new Map()
mkdirSync('.local',{recursive:true})
const log=new DatabaseSync('.local/wallets.sqlite')
log.exec('CREATE TABLE IF NOT EXISTS events (mint TEXT, signature TEXT, body TEXT, at INTEGER, PRIMARY KEY(mint,signature))')
function correlate(social,wallet){
 for(const post of social.posts)for(const c of post.claims){
 c.result='待核实'
 if(!post.mentionsMint){c.reason='原帖未包含本币完整地址，不自动归因。';continue}
 if(c.kind==='锁仓'&&wallet.locks?.items.some(x=>x.fromCreator&&x.confirmed)){
 c.result='部分佐证'
 c.reason='找到创建者代币锁仓。比例基准、约定时区和 LP 锁定仍需单独核实。'
 }
 if(c.kind==='销毁'&&wallet.txs.some(x=>x.burns.some(b=>b.attributed))){
 c.result='部分佐证';c.reason='检测到创建者执行的销毁，仍需比对承诺数量与时间。'
 }
 }
}
mkdirSync('.local/receipts',{recursive:true})
export async function report(key,api,rpc,monitor){
 const [id,sig]=key.split(':')
 if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id)||sig&&!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(sig))throw Error('地址或交易签名格式有误')
 if(pending.get(key)?.until>Date.now())return pending.get(key).task
 if(pending.size>80)pending.clear()
 async function run(){
 let p=await api('pump').then(a=>a.find(x=>x.id===id)).catch(()=>null)
 if(!p){
 const x=await fromPage(id)
 p={id,creator:x.creator,twitter:x.twitter,description:x.description,tx:x.create_tx}
 }
 if(!process.env.RENDER)register(p)
 const [social,wallet,source]=await Promise.all([announcements(p),trace(id,p.creator,sig),monitor.get(id)])
 for(const tx of wallet.txs)if(tx.burns.length||tx.locker||tx.signed&&tx.delta!=='0')log.prepare('INSERT OR IGNORE INTO events VALUES(?,?,?,?)').run(id,tx.signature,JSON.stringify(tx),tx.time||0)
 wallet.history=log.prepare('SELECT body FROM events WHERE mint=? ORDER BY at DESC LIMIT 30').all(id).map(x=>JSON.parse(x.body)).filter(x=>!wallet.txs.some(t=>t.signature===x.signature))
 wallet.history=[...new Map([...wallet.history,...activity(id).filter(t=>t.related&&!wallet.txs.some(x=>x.signature===t.signature))].map(t=>[t.signature,t])).values()].slice(0,50)
 const socialCopy=structuredClone(social)
 correlate(socialCopy,wallet)
 const snapshot={mint:id,creator:p.creator,creation:p.tx,source:'https://pump.fun/coin/'+id,description:p.description,claims:source.claims,social:socialCopy,wallet,checked:Date.now()}
 const receipt=await seal(snapshot,rpc)
 writeFileSync('.local/receipts/'+receipt.digest+'.json',JSON.stringify(receipt))
 return receipt
 }
 const task=run()
 pending.set(key,{until:Date.now()+60000,task})
 try{return await task}catch(e){pending.delete(key);throw e}
}
