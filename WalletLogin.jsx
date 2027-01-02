import {L} from './locale.js'
import React,{useState,useEffect,useRef} from 'react'
import { Wallet, ChevronDown } from 'lucide-react'
import {hexlify,toUtf8Bytes,getAddress} from 'ethers'
import './login.css'

async function api(body){
 const r=await fetch('/api/auth',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 const j=await r.json()
 if(!r.ok)throw Error(j.error||'登录服务暂不可用')
 return j
}
export default function WalletLogin({address,update}){
 const [menu,toggle]=useState(false),[busy,spin]=useState(false),[err,say]=useState('')
 const box=useRef(null)
 const provider=window.okxwallet?.ethereum||window.okxwallet||window.ethereum
 function change(a){document.body.dataset.wallet=a||'';update(a);toggle(false);say('')}
 async function logout(){
 try{await api({action:'logout'});change(null)}catch{say('退出失败，请检查网络重试');toggle(true)}
 }
 useEffect(()=>{
 let ok=true
 const sync=()=>api().then(j=>{if(ok&&j.address!==address)change(j.address)}).catch(()=>{if(ok&&address===undefined)change(null)})
 sync()
 const close=e=>{if(e.key==='Escape'||e.type==='pointerdown'&&!box.current?.contains(e.target))toggle(false)}
 const switchAccount=accounts=>{if(address&&accounts?.[0]?.toLowerCase()!==address.toLowerCase())logout()}
 const switchChain=chain=>{if(address&&Number(chain)!==196)logout()}
 window.addEventListener('focus',sync)
 document.addEventListener('pointerdown',close)
 document.addEventListener('keydown',close)
 provider?.on?.('accountsChanged',switchAccount)
 provider?.on?.('chainChanged',switchChain)
 return()=>{ok=false;window.removeEventListener('focus',sync);document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);provider?.removeListener?.('accountsChanged',switchAccount);provider?.removeListener?.('chainChanged',switchChain)}
 },[address,provider])
 async function login(){
 spin(true);say('')
 try{
 if(!provider?.request)throw Error('未检测到钱包。请在 OKX 钱包浏览器打开本站，或安装支持 X Layer 的浏览器钱包。')
 const request=(method,params=[])=>provider.request({method,params})
 const [raw]=await request('eth_requestAccounts')
 const account=getAddress(raw)
 if(Number(await request('eth_chainId'))!==196){
 try{await request('wallet_switchEthereumChain',[{chainId:'0xc4'}])}
 catch(e){
 if(e.code!==4902)throw e
 await request('wallet_addEthereumChain',[{chainId:'0xc4',chainName:'X Layer',nativeCurrency:{name:'OKB',symbol:'OKB',decimals:18},rpcUrls:['https://rpc.xlayer.tech'],blockExplorerUrls:['https://www.oklink.com/x-layer']}])
 await request('wallet_switchEthereumChain',[{chainId:'0xc4'}])
 }
 }
 const check=async()=>{if(Number(await request('eth_chainId'))!==196||getAddress((await request('eth_accounts'))[0])!==account)throw Error('请切换到 X Layer 主网并确认当前账户。')}
 await check()
 const data={address:account,chainId:196}
 const {message,nonce}=await api({...data,action:'challenge'})
 if(!message.startsWith(location.host+' wants you to sign in with your Ethereum account:\n'+account+'\n')||!message.includes('URI: '+location.origin+'\nVersion: 1\nChain ID: 196\nNonce: '+nonce+'\n'))throw Error('登录域名或网络不一致')
 const signature=await request('personal_sign',[hexlify(toUtf8Bytes(message)),account])
 await check()
 const result=await api({...data,action:'verify',nonce,signature})
 if((await api()).address!==result.address)throw Error('请允许本站保存登录 Cookie')
 change(result.address)
 }catch(e){say(e.code===4001?'已取消，仍可使用游客模式。':e.message?.slice(0,160)||'登录失败，请重试');toggle(true)}
 finally{spin(false)}
 }
 return <div className="login" ref={box}>
 <button className="walletButton" aria-expanded={menu} disabled={busy||address===undefined} onClick={()=>toggle(!menu)}><Wallet size={17}/>{address?address.slice(0,5)+'…'+address.slice(-4):L("钱包登录","Sign in")}<ChevronDown size={14}/></button>
 {menu&&<div className="walletMenu">
 <b>{L("X Layer 主网 · 196","X Layer Mainnet · 196")}</b>
 {address?<><p>{address}</p><p>{L("关注、个人记录和挑战战绩按钱包同步。","Watchlists, notes and results sync with your wallet.")}</p><button onClick={logout}>{L("退出登录","Sign out")}</button></>:<>
 <p>{L("使用一次签名登录，免费参与挑战。不会发起转账或代币授权，游客战绩单独保留。","Sign once for free challenges. No transfer or approval. Guest history stays separate.")}</p>
 <button disabled={busy} onClick={login}>{busy?L("请在钱包中确认…","Check your wallet…"):L("连接钱包并签名","Connect and sign")}</button></>}
 {err&&<p role="alert">{err}</p>}
 </div>}</div>
}
