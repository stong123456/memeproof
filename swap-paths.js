import {formatUnits} from 'ethers'
import {pad,manager} from './fingerprint.js'
export const ledgerHook='0xeecab927f012dab5be28558c24ac00451f6720cc'
export const ledgerEvent='0x9974e18439e1be35bed06dd8c03ef340ed502fa7438ba3a9f14fcd44ae9d104a'
const zero=pad('0x0'),dead=pad('0xdead')
const transfer='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const words=l=>/^0x(?:[a-f0-9]{64})+$/.test(l.data)?l.data.slice(2).match(/.{64}/g).map(x=>BigInt('0x'+x)):[]
export function ledgerSwap(token,logs,burn){
 const [a,b,c,d]=logs
 if(logs.length!==4||c!==burn||a.address!==manager||b.address!==manager||d.address!==ledgerHook||
 a.topics[0]!=='0x1b3d7edb2e9c0b0e7c525b20aaaef0f5940d2ed71663c7d39266ecafac728859'||a.topics[1]!==pad(ledgerHook)||a.topics[2]!==zero||a.topics[3]!==zero||
 b.topics[0]!=='0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f'||b.topics[2]!==pad(ledgerHook)||d.topics[0]!==ledgerEvent||d.topics[1]!==pad(token))return
 const [operator,paid]=words(a),[delta,out]=words(b),[spent,received]=words(d)
 if(words(a).length!==2||words(d).length!==2||operator!==BigInt(ledgerHook)||!paid||words(b).length!==6||paid!==spent||paid!==-BigInt.asIntN(256,delta)||out!==received||out!==BigInt(c.data))return
 return {kind:'钩子回购转黑洞',executor:ledgerHook,gross:'0',input:formatUnits(paid,18),method:'钩子扣账、兑换支出和黑洞到账一致。资金来源待核实。'}
}
export function pairSwap(token,logs,burn){
 const pair='0x'+burn.topics[1].slice(-40)
 const swaps=logs.filter(l=>l.address===pair&&l.topics[0]==='0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822')
 if(swaps.length!==1)return
 const s=swaps[0],sync=logs[logs.indexOf(s)-1],v=words(s)
 if(s.topics[2]!==dead||v.length!==4||sync?.address!==pair||sync.topics[0]!=='0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1'||logs.indexOf(burn)>=logs.indexOf(sync))return
 const i=v[2]?0:1
 if(v[i]||!v[1-i]||v[3-i]||v[2+i]!==BigInt(burn.data)||words(sync).length!==2)return
 const payments=logs.filter(l=>l.address!==token&&l.topics[0]===transfer&&l.topics.length===3&&l.topics[1]===s.topics[1]&&l.topics[2]===pad(pair)&&words(l)[0]===v[1-i]&&logs.indexOf(l)<logs.indexOf(burn))
 if(payments.length!==1)return
 return {kind:'交易池兑换转黑洞',pairIndex:i,quote:payments[0].address,reserve:words(sync)[i].toString(),method:'交易池兑换输出直达黑洞，付款方归属未核实。'}
}
