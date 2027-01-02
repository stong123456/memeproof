import {sha256,keccak256,Interface} from 'ethers'
const impl='0x5ce34faaa0d66d4433078ed657dc02836005d4b5'
const implementationSha='0xceff58a6f6bd155ac36ca3fdffa9190258048d91ee487828aeb1ffb216eaf28f'
const implementations=new Map([[impl,implementationSha],['0x9f9d2544e82fc2155a3b6265c28a4dc57707a30b','0x9e176f189063d43ee1c62349be38ecca1b3321ae078065bf2c582737a972a0f8']])
export const factory='0xd8661274b6b7e4c576a18cbd797f7727d73608e4'
export const manager='0x360e68faccca8ca495c1b759fd9eee466db9fb32'
export const hook='0xe6962a9523ae386c231b195892f0c6cd478ae8ec'
export const [launch,buyback,hookBuy,hookBurn,initialize]=["0x007b16cc82f94a7dc872a4114e53c6806206408caa86a6a0f7ce9dff1ba06000","0xcc9fb7682a64c3b74bb456f1c50559e6cd256a523872d739d52334f81b711b23","0xbca4fa2181041fcf5d4ba2e2807c8cff4fb6ce00a44ebe11fac503bffa6ea221","0x913c992353dc81b7a8ba31496c484e9b6306bd2f6c509a649a38fdf5e1c953b2","0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438"]
export const pad=a=>'0x'+a.slice(2).padStart(64,'0')
const zero=pad('0x0')
export function cloneTarget(code,token){
 const m=/^0x363d3d373d3d3d363d73([a-f0-9]{40})5af43d82803e903d91602b57fd5bf3([a-f0-9]{64})$/.exec(code)
 return m&&implementations.has('0x'+m[1])&&'0x'+m[2]===pad(token)?'0x'+m[1]:null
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
 const alternate='0xf472f301b1a28d46efe520d14443d4029ceda8ec'
 const trade=logs.find(l=>[hook,alternate].includes(l.address)&&l.topics[1]===pad(token)&&l.topics[0]==='0xb426285c5b5aff19571e1707b119c178944655900009a5fd682c1332860d10ec'&&l.data.slice(2,66)===pad(router).slice(2))
 if(!trade)return
 const code=await rpc('eth_getCode',[router,height])
 const impl=cloneTarget(code,token)
 if(!impl||trade.address!==(impl==='0x9f9d2544e82fc2155a3b6265c28a4dc57707a30b'?alternate:hook))return
 const target=await rpc('eth_getCode',[impl,height])
 if(sha256(target)!==implementations.get(impl))return
 return {family:'Xeno · 回购路由',router,tradeHook:trade.address,implementation:impl,routerHash:keccak256(code),implementationHash:keccak256(target)}
}

const runtime=new Map([
 ['ledger',['0xeecab927f012dab5be28558c24ac00451f6720cc','05ea64155c9cd288d5a14e9bac5ced387b05aec53e0381889ed6c73c7f5bdb2c','账本钩子 · 回购']],
 ['钩子回购转黑洞',['0x191de0cb778aa85c35af385e1fe0ac82bdf6eacc','17a353ecd7bf91b537807b95f4fc43457a4c1f9d24d63b3b0a95027d189b03f3','手续费钩子 · 回购']],
 ['钩子转黑洞',['0xf7f1e3c61d1e1cbd513628689498353c693a03a0','76fa271351c8cc958d9a5fad6138f8e628ce9e43ac92f8c8a9f7de4657f73e0c','代币钩子 · 转黑洞']],
 ['兑换后转黑洞',['0x2327efd99f1cb2a20e534563fc3c8034f7a6cff1','9b503639aa56e244ee1c1aae569eecbdb8706f28459725a6485d0dd46ac29177','钱包路由 · 兑换']]
])
export async function runtimeProfile(kind,height,rpc){
 const rule=runtime.get(kind)
 if(!rule)return
 const [router,digest,family]=rule
 const code=await rpc('eth_getCode',[router,height])
 if(sha256(code)==='0x'+digest)return {router,routerHash:keccak256(code),family}
}
