import {keccak256} from 'ethers'
import {buyback,pad,manager} from './fingerprint.js'
import {transfers} from './actions.js'

export function candidate(token,logs,claim){
 const sinks=transfers(logs).filter(m=>m.token===token&&m.to==='0x'+'dead'.padStart(40,'0')&&BigInt(m.from)!==0n)
 const route=logs.find(l=>l.topics[0]===buyback&&l.topics[1]===pad(token)&&l.topics[2]===pad('0x0'))
 const actor=route?.address||sinks[0]?.from
 if(!actor||!/^0x[a-f0-9]{40}$/.test(actor))return
 const category=!sinks.length?'仅路由事件':sinks.length>1?'多笔转入':claim?.kind==='池内转黑洞'?'池内转出':claim?.kind==='兑换后转黑洞'?'兑换后转入':route?'路由关联转入':actor===manager?'池管理器转入':'直接转入'
 return {actor,category}
}
export async function sample(pool,rpc,r,logs,claim){
 const item=candidate(r.token,logs,claim)
 if(!item)return
 const height='0x'+r.height.toString(16)
 let code=await rpc('eth_getCode',[item.actor,height])
 if(code==='0x'){
  item.actor=r.token
  item.category+=' · 代币代码'
  code=await rpc('eth_getCode',[r.token,height])
 }
 if(!/^0x(?:[0-9a-f]{2})+$/.test(code))return
 await pool.query(`insert into mp.mechanism_samples(mint,txid,height,actor,code_hash,category)
 values($1,$2,$3,$4,$5,$6) on conflict do nothing`,[r.token,r.txid,r.height,item.actor,keccak256(code),item.category])
}
let cached,expires=0
export async function radar(pool){
 if(cached&&Date.now()<expires)return cached
 const {rows:[result]}=await pool.query(`
 with events as (select mint,txid,bool_and(done) done from mp.chain_events group by 1,2),
 unresolved as (select s.* from mp.mechanism_samples s where not exists(select from mp.flow_history h where h.mint=s.mint and h.txid=s.txid and (h.claim->>'buyback'='true' or h.claim->>'accounted'='true'))),
 groups as (select code_hash,category,count(*) n,count(distinct mint) tokens,max(height) height from unresolved group by 1,2),
 classified as (select h.claim->>'kind' label,count(*) n,count(distinct h.mint) tokens,max(h.at_ms) latest from mp.flow_history h where h.claim->>'buyback'='true' or h.claim->>'accounted'='true' group by 1),
 progress as (select *,lag(edge) over(order by minute) prev from mp.scan_log where minute>now()-interval '24 hours')
 select now() at_time,
 (select count(*) from mp.chain_projects) projects,
 (select count(*) from events) total,
 (select count(*) from events where not done) pending,
 (select count(*) from events e join mp.flow_history h using(mint,txid) where e.done and (h.claim->>'buyback'='true' or h.claim->>'accounted'='true')) matched,
 (select count(distinct code_hash) from unresolved) unknown,
 (select json_agg(c order by n desc) from classified c) categories,
 (select json_agg(x) from (select g.*,s.actor,s.mint,s.txid from groups g join lateral (select actor,mint,txid from unresolved u where u.code_hash=g.code_hash and u.category=g.category and u.height=g.height limit 1) s on true order by g.n desc,g.height desc limit 10)x) samples,
 (select json_object_agg(name,height) from mp.flow_cursor where name in ('origin','history','protocolLive','protocolBack')) cursors,
 (select json_build_object('observed',count(*),'advanced',count(*) filter(where edge>prev),'last',max(updated),'edge',max(edge),'first',min(minute),'back',max(history)-min(history)) from progress) monitor`)
 cached=result
 expires=Date.now()+30000
 return result
}
