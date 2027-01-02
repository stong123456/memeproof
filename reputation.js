export function reputation(q,claims=[]){
  const points = (n,max,scale)=>Number.isFinite(n)&&n>=0 ? Math.round(max*Math.min(1,Math.log10(1+n)/Math.log10(1+scale))) : null
  const top=q?.top10
  const factors=[
    ['持有分布',Number.isFinite(top)&&top>=0&&top<=100?Math.round(40*(1-top/100)):null,40,'前十持仓 '+(top==null?'未知':top.toFixed(2)+'%')],
    ['流动性',points(q?.liquidity,30,1000000),30,'100 万美元封顶'],
    ['持有人',points(q?.holders,30,10000),30,'1 万地址封顶']
  ]
  const structure=factors.some(f=>f[1]==null)?null:factors.reduce((s,f)=>s+f[1],0)
  const unique=new Map()
  for(const c of claims){
    if(!c.quote||!['按期完成','逾期完成','未达标'].includes(c.status))continue
    const key=c.criterion || c.quote.trim()+'|'+c.kind
    unique.set(key,unique.has(key)&&unique.get(key)!==c.status?'争议中':c.status)
  }
  const settled=[...unique.values()].filter(s=>s!=='争议中')
  const delivery=settled.length>=3?Math.round(100*settled.reduce((s,v)=>s+(v==='按期完成'?1:v==='逾期完成' ? 0.5 : 0),0)/settled.length):null
  const flows=[...new Map(claims.filter(c=>c.mechanism&&c.buyback!==false&&c.status==='链路已核实'&&c.txid&&c.blockHash).map(c=>[c.txid,c])).values()]
  const matched=flows.filter(c=>c.exact).length
  const carried=flows.filter(c=>!c.exact&&c.reconciled&&c.sourceTx).length
  const ledger=flows.filter(c=>!c.exact&&!c.reconciled&&c.accounted).length
  const transfers=[...new Map(claims.filter(c=>c.mechanism&&c.buyback===false&&c.status==='仅转入已核实'&&['池内转黑洞','钩子转黑洞','交易池兑换转黑洞','兑换净额转黑洞','兑换后转黑洞'].includes(c.kind)&&c.txid&&c.blockHash).map(c=>[c.txid,c])).values()]
  const balanced=transfers.filter(c=>c.accounted).length
  const transferScore=transfers.length>=3?Math.round(100*balanced/transfers.length):null
  const mechanism=flows.length>=3?Math.round(50+50*(matched+carried+ledger)/flows.length):null
  const observedScore=structure==null||mechanism==null?null:Math.round(.4*structure+.6*mechanism)
  return {transferScore,balanced,transferSamples:transfers.length,ledger,structure,factors,delivery,mechanism,matched,carried,samples:flows.length,observedScore,count:settled.length,score:structure==null||delivery==null?null:Math.round(.4*structure+.6*delivery)}
}
