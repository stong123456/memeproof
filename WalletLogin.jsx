import { validateLogin } from './auth-message.js'
import { L } from './locale.js'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Wallet, ChevronDown } from 'lucide-react'
import { hexlify, toUtf8Bytes, getAddress } from 'ethers'
import './login.css'

// A failed logout must survive navigation even if the HttpOnly cookie remains.
const blocked = () => {
  try {
    return localStorage.getItem('mp:logout-pending') === '1'
  } catch {
    return false
  }
}
function blockRestore(value) {
  try {
    if (value) localStorage.setItem('mp:logout-pending', '1')
    else localStorage.removeItem('mp:logout-pending')
  } catch {
    /* The in-memory lock remains active if storage is disabled. */
  }
}

async function api(body) {
  const r = await fetch('/api/auth', {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' }),
  })
  const j = await r.json()
  if (!r.ok) throw Error(j.error || '登录服务暂不可用')
  return j
}
async function matches(provider, address) {
  if (!provider?.request) return false
  const [account] = await provider.request({ method: 'eth_accounts', params: [] })
  return (
    !!account &&
    getAddress(account) === address &&
    Number(await provider.request({ method: 'eth_chainId', params: [] })) === 196
  )
}
export default function WalletLogin({ address, update }) {
  const [menu, toggle] = useState(false),
    [busy, spin] = useState(false),
    [err, say] = useState('')
  const box = useRef(null)
  const provider = window.okxwallet?.ethereum || window.okxwallet || window.ethereum
  const epoch = useRef(0),
    locked = useRef(false)
  const [retry, setRetry] = useState(false)
  const change = useCallback(
    (a) => {
      document.body.dataset.wallet = a || ''
      update(a)
      toggle(false)
      say('')
    },
    [update],
  )
  const logout = useCallback(async () => {
    if (locked.current) return
    locked.current = true
    epoch.current++
    blockRestore(true)
    change(null)
    spin(true)
    try {
      await api({ action: 'logout' })
      blockRestore(false)
      setRetry(false)
    } catch {
      setRetry(true)
      say('本机已隐藏个人记录，服务端退出未确认，请重试')
      toggle(true)
    } finally {
      locked.current = false
      spin(false)
    }
  }, [change])
  useEffect(() => {
    let ok = true
    async function sync() {
      if (locked.current || retry) return
      if (blocked()) {
        logout()
        return
      }
      const turn = ++epoch.current
      const active = () => ok && turn === epoch.current
      try {
        const j = await api()
        if (!active()) return
        if (j.address && !(await matches(provider, j.address))) {
          if (active()) logout()
          return
        }
        if (active() && j.address !== address) change(j.address)
      } catch {
        if (active() && address !== null) change(null)
      }
    }
    sync()
    const timer = setInterval(sync, 60000)
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) toggle(false)
    }
    const switchAccount = (accounts) => {
      if (address && accounts?.[0]?.toLowerCase() !== address.toLowerCase()) logout()
    }
    const switchChain = (chain) => {
      if (address && Number(chain) !== 196) logout()
    }
    const storage = (event) => {
      if (event.key !== 'mp:logout-pending' || locked.current) return
      epoch.current++
      change(null)
      if (!event.newValue) setRetry(false)
    }
    window.addEventListener('storage', storage)
    window.addEventListener('focus', sync)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    provider?.on?.('accountsChanged', switchAccount)
    provider?.on?.('chainChanged', switchChain)
    return () => {
      ok = false
      clearInterval(timer)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', sync)
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
      provider?.removeListener?.('accountsChanged', switchAccount)
      provider?.removeListener?.('chainChanged', switchChain)
    }
  }, [address, provider, retry, change, logout])
  async function login() {
    if (locked.current) return
    locked.current = true
    epoch.current++
    let verifying = false
    spin(true)
    say('')
    try {
      if (!provider?.request)
        throw Error('未检测到钱包。请在 OKX 钱包浏览器打开本站，或安装支持 X Layer 的浏览器钱包。')
      const request = (method, params = []) => provider.request({ method, params })
      const [raw] = await request('eth_requestAccounts')
      const account = getAddress(raw)
      if (Number(await request('eth_chainId')) !== 196) {
        try {
          await request('wallet_switchEthereumChain', [{ chainId: '0xc4' }])
        } catch (e) {
          if (e.code !== 4902) throw e
          await request('wallet_addEthereumChain', [
            {
              chainId: '0xc4',
              chainName: 'X Layer',
              nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
              rpcUrls: ['https://rpc.xlayer.tech'],
              blockExplorerUrls: ['https://www.oklink.com/x-layer'],
            },
          ])
          await request('wallet_switchEthereumChain', [{ chainId: '0xc4' }])
        }
      }
      const check = async () => {
        if (!(await matches(provider, account))) throw Error('请切换到 X Layer 主网并确认当前账户。')
      }
      await check()
      const data = { address: account, chainId: 196 }
      const { message, nonce } = await api({ ...data, action: 'challenge' })
      validateLogin(location.origin, account, { message, nonce })
      const signature = await request('personal_sign', [hexlify(toUtf8Bytes(message)), account])
      await check()
      verifying = true
      const result = await api({ ...data, action: 'verify', nonce, signature })
      if (result.address !== account || (await api()).address !== account)
        throw Error('请允许本站保存登录 Cookie')
      await check()
      change(result.address)
    } catch (e) {
      if (verifying) {
        try {
          await api({ action: 'logout' })
        } catch {
          blockRestore(true)
          setRetry(true)
        }
      }
      say(e.code === 4001 ? '已取消，仍可使用游客模式。' : e.message?.slice(0, 160) || '登录失败，请重试')
      toggle(true)
    } finally {
      locked.current = false
      spin(false)
    }
  }
  return (
    <div className="login" ref={box}>
      <button
        className="walletButton"
        aria-expanded={menu}
        disabled={busy || address === undefined}
        onClick={() => toggle(!menu)}
      >
        <Wallet size={17} />
        {address ? address.slice(0, 5) + '…' + address.slice(-4) : L('钱包登录', 'Sign in')}
        <ChevronDown size={14} />
      </button>
      {menu && (
        <div className="walletMenu">
          <b>{L('X Layer 主网 · 196', 'X Layer Mainnet · 196')}</b>
          {retry ? (
            <button disabled={busy} onClick={logout}>
              {L('重试退出', 'Retry sign out')}
            </button>
          ) : address ? (
            <>
              <p>{address}</p>
              <p>
                {L(
                  '关注、个人记录和挑战战绩按钱包同步。',
                  'Watchlists, notes and results sync with your wallet.',
                )}
              </p>
              <button onClick={logout}>{L('退出登录', 'Sign out')}</button>
            </>
          ) : (
            <>
              <p>
                {L(
                  '使用一次签名登录，免费参与挑战。不会发起转账或代币授权，游客战绩单独保留。',
                  'Sign once for free challenges. No transfer or approval. Guest history stays separate.',
                )}
              </p>
              <button disabled={busy} onClick={login}>
                {busy ? L('请在钱包中确认…', 'Check your wallet…') : L('连接钱包并签名', 'Connect and sign')}
              </button>
            </>
          )}
          {err && <p role="alert">{err}</p>}
        </div>
      )}
    </div>
  )
}
