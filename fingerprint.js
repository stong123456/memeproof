import {sha256,keccak256,Interface} from 'ethers'
const impl='0x5ce34faaa0d66d4433078ed657dc02836005d4b5'
const implementationSha='0xceff58a6f6bd155ac36ca3fdffa9190258048d91ee487828aeb1ffb216eaf28f'
export const factory='0xd8661274b6b7e4c576a18cbd797f7727d73608e4'
export const manager='0x360e68faccca8ca495c1b759fd9eee466db9fb32'
export const hook='0xe6962a9523ae386c231b195892f0c6cd478ae8ec'
export const [launch,buyback,hookBuy,hookBurn,initialize]=["0x007b16cc82f94a7dc872a4114e53c6806206408caa86a6a0f7ce9dff1ba06000","0xcc9fb7682a64c3b74bb456f1c50559e6cd256a523872d739d52334f81b711b23","0xbca4fa2181041fcf5d4ba2e2807c8cff4fb6ce00a44ebe11fac503bffa6ea221","0x913c992353dc81b7a8ba31496c484e9b6306bd2f6c509a649a38fdf5e1c953b2","0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438"]
export const pad=a=>'0x'+a.slice(2).padStart(64,'0')
const zero=pad('0x0')
export function cloneTarget(code,token){
 const m=/^0x363d3d373d3d3d363d73([a-f0-9]{40})5af43d82803e903d91602b57fd5bf3([a-f0-9]{64})$/.exec(code)
 return m&&'0x'+m[1]===impl&&'0x'+m[2]===pad(token)?impl:null
}
const erc=new Interface(['function symbol() view returns (string)','function decimals() view returns (uint8)'])
export async function metadata(token,height,rpc){
 const call=async k=>erc.decodeFunctionResult(k,await rpc('eth_call',[{to:token,data:erc.encodeFunctionData(k)},height]))[0]
 const [code,symbol,decimals]=await Promise.all([rpc('eth_getCode',[token,height]),call('symbol'),call('decimals')])
 if(!symbol.trim()||symbol.length>80||decimals>80n||!/^0x(?:[0-9a-f]{2})+$/.test(code))throw Error('unsupported token')
 return {codeHash:keccak256(code),symbol:symbol.trim()}
}
export async function routerFingerprint(token,logs,height,rpc){
 const end=logs.find(l=>l.topics[0]===buyback&&l.topics[1]===pad(token)&&l.topics[2]===zero)
 if(!end)return
 const router=end.address
 const trade=logs.find(l=>l.address===hook&&l.topics[1]===pad(token)&&l.topics[0]==='0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec'&&l.data.slice(2,66)===pad(router).slice(2))
 if(!trade)return
 const code=await rpc('eth_getCode',[router,height])
 if(!cloneTarget(code,token))return
 const target=await rpc('eth_getCode',[impl,height])
 if(sha256(target)!==implementationSha)return
 return {family:'Xeno · 回购路由',router,implementation:impl,routerHash:keccak256(code),implementationHash:keccak256(target)}
}
