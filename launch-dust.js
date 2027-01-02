import {initialize,manager,pad} from './fingerprint.js'
const transfer='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const modify='0xf208f4912782fd25c7f114ca3723a2d5dd6f3bcc3ac8db5af63baa85f711d5ec'
const z=pad('0x0'),dead=pad('0xdead')
export function launchDust(token,logs,burn){
 const actor=burn.topics[1],asset=pad(token)
 const before=logs.slice(0,logs.indexOf(burn))
 const init=before.find(l=>l.address===manager&&l.topics[0]===initialize&&l.topics[2]===z&&l.topics[3]===asset)
 if(!init||actor===z||actor===pad(manager))return false
 const liquidity=before.find(l=>l.address===manager&&l.topics[0]===modify&&l.topics[1]===init.topics[1]&&/^0x[a-f0-9]{256}$/.test(l.data)&&BigInt.asIntN(256,BigInt('0x'+l.data.slice(130,194)))>0n)
 if(!liquidity||before.indexOf(init)>=before.indexOf(liquidity))return false
 const moves=before.filter(l=>l.address===token&&l.topics[0]===transfer&&l.topics.length===3&&/^0x[a-f0-9]{64}$/.test(l.data))
 const incoming=moves.filter(l=>l.topics[2]===actor),outgoing=moves.filter(l=>l.topics[1]===actor)
 if(incoming.length!==1||outgoing.length!==1||outgoing[0].topics[2]!==pad(manager)||before.indexOf(outgoing[0])<before.indexOf(liquidity)||moves.indexOf(incoming[0])>=moves.indexOf(outgoing[0]))return false
 const total=BigInt(incoming[0].data),left=BigInt(burn.data)
 return left>0n&&left*1000000n<total&&total===BigInt(outgoing[0].data)+left&&moves.some(l=>l.topics[1]===z&&BigInt(l.data)===total)
}
