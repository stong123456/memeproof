import { isAddress as isSolana } from '@solana/addresses'
import {tr} from './locale.js'
import {ActivityBoard} from './ActivityBoard.jsx'
import {WalletNetwork} from './WalletNetwork.jsx'
import {Funds} from './Funds.jsx'
import {RadarPanel} from './RadarPanel.jsx'
import {Buybacks} from './Buybacks.jsx'
import { discoverable, uniqueMarkets } from './rank.js'
import { imageSources } from './images.js'
import { Explore, PumpGuide, Ecosystem } from './Guide.jsx'
import { Native } from './Intel.jsx'
import { Stats, PlatformStats } from './Stats.jsx'
import { MarketPanel, MarketLine, useMarket } from './Market.jsx'
import { ChartPanel, Reputation } from './Detail.jsx'
import { Heat } from './Heat.jsx'
import WalletLogin from './WalletLogin.jsx'
import { inspectReceipt, checkFingerprint } from './receipt.js'
import { Alerts, DNA } from './Intel.jsx'
import { useProfile } from './Profile.jsx'
import { loadRecords, storeText } from './storage.js'
import { safeLink as safe, projectLink } from './links.js'
import League from './League.jsx'
import { Radar } from './Radar.jsx'
import Verifier from './Verifier.jsx'
import { Flame, ShieldCheck, Trophy, Users, Compass } from 'lucide-react'
import { Background } from './Background.jsx'
import Evidence from './Evidence.jsx'
import React, { useState as state, useEffect as effect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Star,
  Search,
  ArrowRight,
  Copy,
  ExternalLink,
  RefreshCw,
  X,
  Share2,
  BookmarkPlus,
} from 'lucide-react'
import './style.css'
import './home.css'
import { Demo, Coverage, BoardMenu, VerifyButton } from './FrontPage.jsx'
import { screen, paths, pageFeeds } from './screens.js'
import './front.css'
import { Discovery } from './Discovery.jsx'
import {Lab, TimeMachine, Transparency} from './ProofHub.jsx'
import {Shared,pulse,pin as productionPin} from './Cards.jsx'
import {L,en,toggleLocale} from './locale.js'
const short = (id) => id.slice(0, 5) + '…' + id.slice(-5)
const usd = (n) =>
  n == null ? '—' : '$' + Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
const time = (t) => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '—')
async function get(p) {
  let r = await fetch('/api/' + p, { signal: AbortSignal.timeout(30000) })
  let a = await r.json()
  if (!r.ok) throw Error(a.error)
  return a
}
function local(k, d) {
  const [a, set] = state(() => loadRecords(k, d))
  return [
    a,
    (v) => {
      if (!storeText('mp:' + k, JSON.stringify(v))) return false
      set(v)
      return true
    },
  ]
}
function Chart({ p, detail = false }) {
  const layer = /^0x[a-f0-9]{40}$/i.test(p.id)
  if (!layer && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.id)) return null
  const pump = !layer && (p.chain === 'Pump.fun' || p.url === 'https://pump.fun/coin/' + p.id)
  const provider = layer ? 'OKX · X Layer' : pump ? 'Pump.fun' : 'DEX Screener'
  const href = layer
    ? 'https://web3.okx.com/zh-hans/token/x-layer/' + p.id.toLowerCase()
    : pump
      ? 'https://pump.fun/coin/' + p.id
      : 'https://dexscreener.com/solana/' + p.id
  return (
    <a
      className="chart-out"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={p.symbol + ' · ' + provider + ' 看 K 线'}
      href={href}
    >
      {detail ? provider + ' · ' : ''}看 K 线 <ExternalLink size={14} />
    </a>
  )
}
function Avatar({ p }) {
  return <TokenIcon key={p.id + ':' + p.img} p={p} />
}
function TokenIcon({ p }) {
  const [index, next] = state(0)
  const candidates = imageSources(p.img)
  const [ref, quote] = useMarket(p.id, index >= candidates.length)
  const url = [...new Set([...candidates,...imageSources(quote?.img)])][index]
  return (
    <span ref={ref} className="avatar" title={url ? p.symbol : "暂无可核验头像"}>
      <span aria-hidden="true">{Array.from(p.symbol || '—').slice(0,2).join('').toUpperCase()}</span>
      {url && (
        <img
          key={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          src={url}
          onError={() => next(index + 1)}
          onLoad={(e) => e.currentTarget.classList.add('loaded')}
        />
      )}
    </span>
  )
}
function Claims({ id, tick, verify, onEvidence }) {
  const [data, set] = state(null)
  effect(() => {
    let stop = false
    onEvidence(null)
    get('story?q=' + encodeURIComponent(id))
      .then((a) => {
        if (stop) return
        if (!a.receipt) {
          if (!a.failed && a.claims?.length) throw Error('缺少声明签名')
          return set(a)
        }
        const { snapshot, fingerprint } = inspectReceipt(a.receipt)
        checkFingerprint(fingerprint, productionPin)
        if (
          snapshot.kind !== 'statement' ||
          snapshot.mint !== id ||
          !Array.isArray(snapshot.claims) ||
          !Array.isArray(snapshot.samples)
        )
          throw Error('凭证与代币不匹配')
        onEvidence({id,claims:snapshot.claims,receipt:a.receipt,s:snapshot,versions:a.versions})
        set({
          receipt: a.receipt,
          claims: snapshot.claims,
          samples: snapshot.samples,
          history: snapshot.history,
          seen: snapshot.observed.first,
          latest: snapshot.observed.last,
          url: 'https://pump.fun/coin/' + id,
        })
      })
      .catch(() => {
        if (!stop) set({ failed: true })
      })
    return () => {
      stop = true
    }
  }, [id, tick])
  if (!data) return <p>正在比对 Pump.fun 原文与公开记录…</p>
  return (
    <div className="audit">
      {data.failed && <p>暂未能读取或核实声明，历史内容仅供参考。</p>}
      {!data.failed && !data.claims.length && <p>当前简介中未识别到支持的承诺。其他渠道尚未覆盖。</p>}
      {data.claims?.map((c, i) => (
        <div key={i} className="finding">
          <div className="row">
            <b>{tr(c.kind)}</b>
            <mark>{tr(c.status)}</mark>
          </div>
          <blockquote>{c.quote}</blockquote>
          <p>{c.reason}</p>
          {c.deadline && <p>{L("截止 ","Deadline ")}{time(c.deadline)}</p>}
          {c.key === 'live' && (
            <details>
              <summary>近 24 小时在播采样 · {data.samples.length} 个分钟点</summary>
              <p>取自 Pump.fun 在播列表。未采到不等于离线，列表可能缓存。</p>
              <p>{data.samples.slice(0, 10).map(time).join(' / ')}</p>
            </details>
          )}
        </div>
      ))}
      {data.receipt && (
        <button className="capture" onClick={() => verify(data.receipt)}>
          <ShieldCheck size={17} />{L("验证并下载声明凭证","Check and download")}</button>
      )}
      {data.seen && (
        <>
          <a href={projectLink(data.url) ? data.url : undefined} target="_blank" rel="noreferrer">
            Pump.fun 原文 ↗
          </a>
          <p>
            首次采集 {time(data.seen)}
            <br />
            最近读取 {time(data.latest)}
            <br />
            平台简介未经发布者签名核验，机器提取可能有误。
          </p>
          {data.history?.length > 0 && (
            <details>
              <summary>{L("历史版本","Versions")}</summary>
              {data.history.map((h) => (
                <p key={h.seen}>
                  {time(h.seen)} · {h.text}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </div>
  )
}
const tokenPath = id => '/token/'+(id.startsWith('0x')?'xlayer/'+id.toLowerCase():'solana/'+id)
function fromPath(){
  const id=location.pathname.split('/')[3]
  if(!id || !location.pathname.startsWith('/token/'))return null
  return {id:id.startsWith('0x')?id.toLowerCase():id,shared:true,symbol:short(id),chain:id.startsWith('0x')?'X Layer':'Solana'}
}
function App() {
  effect(()=>{pulse('visit')},[])
  const [routeKey,setRouteKey]=state(location.hash)
  const [wallet, session] = state(undefined)
  const [verifying, verify] = state(null)
  const previousWallet = React.useRef(wallet)
  effect(() => {
    if (previousWallet.current !== undefined && previousWallet.current !== wallet)
      verify(file => file === true ? file : null)
    previousWallet.current = wallet
  }, [wallet])
  const [looking, lookup] = state(false)
  const searchId = React.useRef(0)
  const [db, set] = state({}),
    [errors, err] = state({}),
    [page, go] = state(() => screen(location.hash).page),
    [board, setBoard] = state(() => screen(location.hash).board),
    [q, type] = state(''),
    [results, show] = state([]),
    [selected, selectToken] = state(fromPath),
    [msg, say] = state(''),
    [guestSaved, guestSave] = local('saved', []),
    [guestNotes, guestWrite] = local('notes', []),
    [votes] = local('votes', {}),
    [busy, spin] = state(false)
  const {
    saved,
    notes,
    save: commit,
    banner,
  } = useProfile(wallet, { saved: guestSaved, notes: guestNotes, save: guestSave, write: guestWrite }, say)
  const save = (saved) => commit({ saved })
  const write = (notes) => commit({ notes })
  const { pump = [], x = [], cto = [] } = db
  const extra = errors.coverage ? [] : db.coverage?.rows || []
  const swaps = extra.filter(p => p.chain === 'PumpSwap')
  const logos = new Map((db.okx?.rows || []).map(p=>[p.id,p.img]))
  const xPools = uniqueMarkets([...(errors.x ? [] : x), ...extra.filter(p => p.chain === 'X Layer')])
    .map(p=>({...p,img:logos.get(p.id.toLowerCase()) || p.img}))
  const combined = uniqueMarkets([...(errors.pump ? [] : pump), ...swaps])
  const all = uniqueMarkets([
    ...pump,
    ...xPools,
    ...(db.okx?.rows || []),
    ...cto, ...swaps,
  ])
  const generation = React.useRef(0)
  const feeds = pageFeeds(page, board)
  async function refresh() {
    const id = ++generation.current
    spin(true)
    await Promise.all(
      feeds.map(async (k) => {
        try {
          const v = await get(k)
          if (id !== generation.current) return
          set((a) => ({ ...a, [k]: v }))
          err((a) => ({ ...a, [k]: null }))
        } catch {
          if (id === generation.current) err((a) => ({ ...a, [k]: true }))
        }
      }),
    )
    if (id === generation.current) spin(false)
  }
  effect(() => {
    if (!feeds.length || selected?.id) {
      spin(false)
      return
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    return () => {
      generation.current++
      clearInterval(timer)
    }
  }, [page, board, selected?.id])
  effect(() => {
    const esc = (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) open(null)
    }
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
    }
  }, [])
  effect(() => {
    if (msg) {
      const i = setTimeout(() => say(''), 2400)
      return () => clearTimeout(i)
    }
  }, [msg])
  const [evidence,setEvidence]=state(null)
  const [facts,setFacts]=state(null)
  effect(()=>{
    if(!selected || selected.archive)return
    let cancelled=false
    const id=selected.id
    if(selected.shared)get('coverage').then(v=>{if(!cancelled)set(a=>({...a,coverage:v}))}).catch(()=>{})
    get('proof?q='+encodeURIComponent(id)).then(value=>{if(!cancelled)setFacts({id,value})}).catch(()=>{if(!cancelled)setFacts({id,value:false})})
    return ()=>{cancelled=true}
  },[selected?.id,selected?.archive])
  const [quoteRef,quote]=useMarket(selected?.id,!!selected && !selected.archive,true)
  function cancelSearch() {
    searchId.current++
    lookup(false)
  }
  function open(token){
    if(token) cancelSearch()
    if(token?.id?.startsWith('0x'))token={...token,id:token.id.toLowerCase()}
    if(token?.id && !token.archive && /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(token.id)){
      if(location.pathname!==tokenPath(token.id)) history.pushState({detail:true},'',tokenPath(token.id))
      window.scrollTo(0,0)
    }else if(!token && location.pathname.startsWith('/token/')){
      if(history.state?.detail){history.back();return}
      history.replaceState(null,'','/')
    }
    selectToken(token)
  }
  const restoreSearch = React.useEffectEvent(() => {
    const term=history.state?.term
    if (location.hash !== '#search' || typeof term !== 'string' || !term) return false
    type(term)
    runSearch(term, false)
    return true
  })
  effect(()=>{
    const pop=()=>{
      cancelSearch()
      const token=fromPath()
      selectToken(token)
      if (!token) {
        setRouteKey(location.hash)
        const route=screen(location.hash)
        if (!restoreSearch()) go(route.page)
        setBoard(route.board)
        verify(location.hash==='#verify'||new URLSearchParams(location.search).has('tx') ? true : null)
      }
    }
    window.addEventListener('popstate',pop)
    return ()=>window.removeEventListener('popstate',pop)
  },[])
  function nav(p, tab='activity') {
    if (page === '发现' && p === page && !selected) { window.scrollTo(0, 0); return }
    const slug=p==='榜单' ? tab : paths[p]
    const next='/' + (slug ? '#'+slug : '')
    if (location.pathname + location.search + location.hash !== next || history.state?.search) history.pushState(null,'',next)
    setBoard(tab)
    cancelSearch()
    go(p)
    open(null)
    window.scrollTo(0, 0)
  }
  effect(() => {
    if (restoreSearch()) return
    const id = fromPath()?null:new URLSearchParams(location.search).get('project')
    if (id && /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(id)) {
      type(id)
      history.replaceState(null,'','/')
      open({ id, shared: true, symbol: short(id), chain: id.startsWith('0x') ? 'X Layer' : 'Solana' })
    }
    if (location.hash === '#verify' || new URLSearchParams(location.search).has('tx')) verify(true)
  }, [])
  effect(() => {
    document.body.style.overflow = selected?.archive || verifying ? 'hidden' : ''
  }, [selected, verifying])
  async function search(e) {
    e.preventDefault()
    const term = q
      .trim()
      .replace(/^\$/, '')
      .replace(/^https?:\/\/(www\.)?pump\.fun\/coin\/([^/?#]+).*$/i, '$2')
    if (!term) {
      say('请输入名称或地址')
      return
    }
    return runSearch(term, true)
  }
  async function runSearch(term, push) {
    const current = ++searchId.current
    lookup(true)
    try {
      const match = [...all, ...(db.claims?.feed || [])].filter(
        (p) => p.id === term || (p.id.startsWith('0x') && p.id.toLowerCase() === term.toLowerCase()),
      )
      if (match.length) {
        open(match[0])
        return
      }
      // Opening an exact address must not depend on an indexed liquidity pool.
      const evm = /^0x[0-9a-f]{40}$/i.test(term)
      if (evm || (term.length <= 44 && isSolana(term))) {
        const id = evm ? term.toLowerCase() : term
        open({id, shared:true, symbol:short(id), chain:evm?'X Layer':'Solana'})
        return
      }
      const found =
        term.length > 30
          ? []
          : all.filter((p) => (p.symbol + ' ' + p.name).toLowerCase().includes(term.toLowerCase()))
      if (current !== searchId.current) return
      if (push) history.pushState({search:true,term},'', '/#search')
      go('搜索结果')
      open(null)
      show(null)
      try {
        const a = await get('search?q=' + encodeURIComponent(term))
        if (current === searchId.current) show([...new Map([...a, ...found].map((p) => [p.id, p])).values()])
      } catch {
        if (current === searchId.current) show(found.length ? found : false)
      }
    } finally {
      if (current === searchId.current) lookup(false)
    }
  }
  const copy = async (s) => {
    try {
      await navigator.clipboard.writeText(s)
      say('已复制')
    } catch {
      window.prompt('复制内容', s)
    }
  }
  function star(p) {
    const on = saved.some((a) => a.id === p.id)
    return (
      <button
        aria-label={on ? L("取消关注","Unstar") : L("关注","Star")}
        onClick={async () => {
          if (
            !(await save(
              on
                ? saved.filter((a) => a.id !== p.id)
                : [
                    { id: p.id, symbol: p.symbol, name: p.name, chain: p.chain, url: p.url, img: p.img },
                    ...saved,
                  ],
            ))
          )
            return
          say(on ? '已取消关注' : wallet ? '已同步关注' : '已保存到本机')
        }}
      >
        <Star fill={on ? '#ffda10' : 'none'} />
      </button>
    )
  }
  function card(p) {
    return (
      <article key={p.id}>
        <div className="row">
          <button className="identity" onClick={() => open(p)}>
            <Avatar p={p} />
            <div>
              <strong>${p.symbol}</strong>
              <small>{p.name}</small>
            </div>
          </button>
          {star(p)}
        </div>
        <button className="address" onClick={() => copy(p.id)}>
          {short(p.id)} <Copy size={14} />
        </button>
        <MarketLine p={p} />
        <div className="numbers">
          <div>{L("市值","MCap")}<b>{usd(p.cap)}</b>
          </div>
          <div>
            {p.volume == null && p.volume1h != null ? '1h 交易量' : '24h 交易量'}
            <b>{usd(p.volume ?? p.volume1h)}</b>
          </div>
        </div>
        <div className="row bottom chart-row">
          <label>{p.directoryTime ? 'X Layer · 目录' : p.claim ? 'CTO · Solana' : p.chain}</label>
          <Chart p={p} />
          <button onClick={() => open(p)}>{L("查看档案 ","View profile ")}<ArrowRight size={17} />
          </button>
        </div>
      </article>
    )
  }
  function grid(a) {
    return a?.length ? (
      <div className="grid">{a.map(card)}</div>
    ) : (
      <p>
        {a === null || busy
          ? '正在读取来源…'
          : a === false
            ? '查询失败，请稍后重试。'
            : page === '我的关注'
              ? '点项目右上角的星标，添加关注。'
              : '暂无匹配数据，请检查名称或地址。'}
      </p>
    )
  }
  const home = page === '首页' && (!selected || !!selected.archive),
    match = selected && all.find(a => a.id === selected.id),
    p = selected?.shared ? match || {...selected,symbol:quote?.symbol || selected.symbol,name:quote?.name,img:quote?.img,price:quote?.price,cap:quote?.cap,volume:quote?.volume} : selected && match && !selected.archive
      ? {...match, ...selected, img:selected.img || match.img} : selected
  effect(()=>{ document.title=p ? p.symbol+' · '+p.chain+' | MemeProof' : page==='首页' ? L('MemeProof · 查承诺，看兑现','MemeProof · Check the proof') : tr(page)+' · MemeProof' },[p?.symbol,p?.chain,page])
  const watched = saved.map((s) => all.find((a) => a.id === s.id) || { ...s, cap: null, volume: null })
  const activeX = uniqueMarkets([...(errors.okx ? [] : db.okx?.rows || []), ...xPools]).filter(discoverable)
    .sort((a,b)=> (b.volume1h ?? -1)-(a.volume1h ?? -1) || (b.volume ?? -1)-(a.volume ?? -1))
  const activePump = [...combined].sort((a,b) => Number(!!b.live)-Number(!!a.live)).filter(discoverable)
  const list =
    page === '我的关注'
      ? watched
      : page === '搜索结果'
        ? results
        : page === 'CTO Watch'
          ? cto
          : []
  const linked = pump.filter((a) => a.twitter?.includes('/status/'))

  return (
    <>
      <header>
        <button className="brand" onClick={() => nav('首页')}>
          <img src="/duck-256.png" alt="" />
          MemeProof
        </button>
        <nav aria-label={L("主导航","Navigation")}>
          {['首页', '存证库', '榜单', '发现', 'MemeLeague', 'CTO Watch'].map((n,i) => (
            <button key={n} aria-current={!selected && page === n ? 'page' : undefined} className={!selected && page === n ? 'active' : ''} onClick={() => nav(n)}>
              <span className="desktop-tab">{en?['Home','Proofs','Rankings','MemeRadar','MemeLeague','CTO Watch'][i]:n === '发现' ? 'MemeRadar' : n}</span>
              <span className="small-tab">{(en?['Home','Proofs','Ranks','Radar','Play','CTO']:['首页','存证库','榜单','发现','挑战','CTO'])[i]}</span>
            </button>
          ))}
        </nav>
        <div className="accountbar">
          <button className="v7-language" onClick={toggleLocale} aria-label={L('Switch to English','切换中文')}>{L('EN','中文')}</button>
          <button className="favorite" aria-label={L("我的关注","Watchlist")} onClick={() => nav('我的关注')}>
            <Star size={18} fill="#ffdc21" />
            <span>{L("我的关注 ","Watchlist ")}{saved.length || ''}</span>
          </button>
          <WalletLogin address={wallet} update={session} />
        </div>
      </header>
      <div className="mp-site-body" hidden={!!p && !p.archive}>
      {page === '我的关注' && banner}
      <WalletNetwork key={'watch:'+wallet} {...{wallet,get,saved,nav,verify}} active={page==='我的关注'}/>
      <Alerts
        key={wallet || 'guest'}
        {...{ wallet, saved, notes, verify, open, nav }}
        active={page === '我的关注'}
      />
      {home && (
        <section className="proof-hero">
          <div className="art" />
          <div className="intro">
            <div className="motto">
              <b><ShieldCheck size={16} strokeWidth={2.6} /> X LAYER</b>{L(" BUILD X · 抗量子专场"," BUILD X · POST-QUANTUM")}</div>
            <h1>{L("查承诺，","Don't trust. ")}<span>{L("看兑现。","Check the proof.")}</span>
            </h1>
            <h3>{L("追踪 Meme 项目承诺，在 X Layer 上复验抗量子签名。","Trace meme claims and verify post-quantum signatures on X Layer.")}</h3>
            <form onSubmit={search}>
              <Search size={22} />
              <input
                aria-label={L("搜索代币","Search")}
                required
                maxLength="180"
                value={q}
                onChange={(e) => type(e.target.value)}
                placeholder={L("代币名称、合约地址或 Pump.fun 链接","Token, address or Pump.fun URL")}
              />
              <button disabled={looking} className="black">
                {looking ? L("查询中","Searching") : L("查询","Search")} <ArrowRight size={19} />
              </button>
            </form>
            <div className="hot">
              <Flame size={17} fill="#ff8c45" />
              {activeX.length ? 'X Layer' : L("快捷查询","Quick lookup")}
              {(activeX.length ? activeX : activePump).slice(0, 3).map((a) => (
                <button key={a.id} onClick={() => open(a)}>
                  ${a.symbol}
                </button>
              ))}
              <VerifyButton verify={verify}/>
            </div>
          </div>
        </section>
      )}
      {home && <>
        <Lab {...{verify,nav}}/>
        <Demo {...{verify,nav}}/>
        <Radar {...{ db, busy, refresh, errors, open, Avatar }}>
          <Coverage {...{db,errors,get,nav}}/>
        </Radar>
        <button className="mr-gateway" onClick={()=>nav('发现')}>
          <Compass size={24}/><b>MemeRadar</b><span>{L("筛选新池、追踪资金异动，最多对比 3 个项目","Explore pools, track flows and compare up to 3 projects")}</span>
          <strong>{L("打开雷达 ","Open radar ")}<ArrowRight size={17}/></strong>
        </button>
        <BoardMenu nav={nav}/>
      </>}
      {page==='验证实验室'&&<><Lab full {...{verify,nav}}/><Demo {...{verify,nav}}/></>}
      {page==='公开凭证'&&<Shared key={routeKey} verify={verify}/>}
      {page==='存证库' && <>
        <div className="library-head"><VerifyButton verify={verify}/><button onClick={()=>nav('数据覆盖率')}>{L("数据覆盖率 ","Coverage ")}<ArrowRight size={16}/></button></div>
        <Stats {...{ verify, copy, Avatar, usd }} />
      </>}
      {page==='数据覆盖率' && <>
        <div className="library-head"><button onClick={()=>nav('首页')}>{L("← 返回首页","← Home")}</button><button onClick={()=>nav('存证库')}>{L("存证库 ","Proofs ")}<ArrowRight size={16}/></button></div>
        <Transparency/><PlatformStats/>
        <RadarPanel get={get}/>
      </>}
      {page==='榜单' && <>
        <BoardMenu nav={nav} active={board}/>
        {board==='activity' && <ActivityBoard {...{Avatar,get,verify}}/>}
        {board==='buybacks' && <Buybacks Avatar={Avatar} get={get}/>}
        {board==='heat' && <Heat {...{ db, errors, busy, Avatar, Chart, open, usd, xPools, combined }} />}
      </>}
      {['我的关注','搜索结果','发现','CTO Watch','MemeLeague'].includes(page) && <>
      <div className={'row title'+(page==='发现'?' mr-heading':'')}>
        {page === 'MemeLeague' ? <Trophy /> : page === 'CTO Watch' ? <Users /> : <Compass />}
        <h2>{page === '发现' ? 'MemeRadar' : tr(page)}</h2>
        <button aria-label={L("刷新数据","Refresh")} onClick={()=>{
          refresh()
          if(page==='搜索结果'&&history.state?.term)runSearch(history.state.term,false)
        }} disabled={busy || looking}>
          <RefreshCw size={17} className={busy ? 'spin' : ''} />
        </button>
      </div>
      {Object.entries(errors)
        .filter(([k, v]) => v && feeds.includes(k))
        .map(([k]) => (
          <p key={k}>
            {
              {
                coverage: '扩展交易池',
                library: '存证索引',
                wallets: '资金异动榜',
                archive: '核验历史',
                claims: '承诺采集',
                x: 'GeckoTerminal',
                okx: 'OKX X Layer 热榜',
                block: 'X Layer RPC',
                pump: 'Pump.fun',
                cto: 'DEX Screener',
              }[k]
            }{' '}{L("暂不可用，已有内容可能过期。"," unavailable. Cached content may be outdated.")}</p>
        ))}
      {page === 'CTO Watch' && (
        <p>DEX Screener 收录的 Solana 社区接管申领。申领本身不能证明链上权限已经移交。</p>
      )}
      {page === 'MemeLeague' ? (
        wallet === undefined ? (
          <p>{L("正在读取登录状态…","Checking session…")}</p>
        ) : (
          <League
            key={wallet || 'guest'}
            {...{ wallet, pump, open, verify, Avatar }}
            legacy={wallet ? {} : votes}
            refreshing={busy}
          />
        )
      ) : page === '发现' ? (
        <Discovery key={wallet||'guest'} {...{db, errors, saved, busy, Avatar, open, star, copy, grid, verify, usd, nav}}/>
      ) : grid(list)}
      {page==='发现' && (
        <div className="watch">
          <Background open={open} />
          {linked.length > 0 && (
            <div className="xlist">
              <b>X 原帖关联</b>
              {linked.slice(0, 5).map((a) => (
                <button key={a.id} onClick={() => open(a)}>
                  {a.symbol} ↗
                </button>
              ))}
            </div>
          )}
          {db.archive?.length > 0 && (
            <details className="archive">
              <summary>本机核验历史 · 锁仓与销毁</summary>
              {db.archive.map((a) => (
                <button
                  className="feed"
                  key={a.digest}
                  onClick={() =>
                    open({ id: a.id, symbol: short(a.id), chain: '历史快照', archive: a.digest })
                  }
                >
                  {a.burn ? '销毁' : '锁仓'} · {short(a.id)} · {time(a.checked)}
                </button>
              ))}
            </details>
          )}
        </div>
      )}
      {page==='发现' && <>
        <p>行情来自 GeckoTerminal 与 OKX，已筛除常见稳定币，仍可能包含非 Meme 资产。{x[0]?.directoryTime && '部分池行情受限，目录采集于 '+time(x[0].directoryTime)+'，目录不参与排名。'}</p>
        <Explore verify={verify}/>
      </>}
      </>}
      <footer><div className="v7-footer"><a href="/#lab">Quantum Proof Lab</a><a href="/#stats">{L('透明度看板','Transparency')}</a><a href="/#league">Quantum Passport</a><a href="https://github.com/stong123456/memeproof" target="_blank" rel="noreferrer">GitHub ↗</a></div>{L('每分钟尝试刷新 · 历史履约无法保证投资安全','Updates every minute · Past delivery does not guarantee investment safety')}</footer>
      </div>
      {verifying && <Verifier initial={verifying === true ? null : verifying} close={() => {
        if(location.hash==='#verify'||new URLSearchParams(location.search).has('tx')) history.replaceState(null,'','/')
        verify(null)
      }} />}
      {p && (
        <div className={p.archive ? "shade" : "mp-detail"} onMouseDown={(e) => p.archive && e.target === e.currentTarget && open(null)}>
          {!p.archive && <div className="row trail"><button onClick={()=>open(null)}>{L("← 返回列表","← Back")}</button><b>{p.id.startsWith('0x')?'X Layer · 196':'Solana'}{L(" / 代币档案"," / Token profile")}</b><button onClick={()=>copy(location.origin+tokenPath(p.id))}>{L("分享档案 ","Share ")}<Share2 size={15}/></button></div>}
          <article key={p.id} ref={quoteRef} role={p.archive?'dialog':'main'} aria-modal={p.archive || undefined}>
            <div className="row">
              <Avatar key={p.id} p={p} />
              <h2>{p.symbol}</h2>
              {star(p)}
              {p.archive && <button aria-label="关闭档案" onClick={() => open(null)}><X /></button>}
            </div>
            {p.archive ? (
              <Evidence verify={verify} key={p.archive} id={p.id} archive={p.archive} />
            ) : (
              <>
                {p.directoryTime && <p>行情暂缺 · 交易池资料采集于 {time(p.directoryTime)}</p>}
                <p>
                  {p.name} · {p.chain}
                  {p.dex ? ' / ' + p.dex : ''}
                </p>
                <button className="wrap" onClick={() => copy(p.id)}>
                  {p.id}
                  <Copy size={16} />
                </button>
                <div className="mp-columns"><ChartPanel key={p.id} id={p.id}/><MarketPanel key={'market'+p.id} p={p} usd={usd} /></div>
                {evidence?.id===p.id&&evidence.receipt&&<TimeMachine key={p.id} s={evidence.s} file={evidence.receipt} versions={evidence.versions} verify={verify}/>}
                <Reputation proof={facts?.id===p.id?facts.value:null} id={p.id} quote={quote} claims={evidence?.id===p.id?evidence.claims:[]}/>
                {p.claim && <p>社区申领时间 {time(p.claim)} · 权限移交待核实</p>}
                {p.description && (
                  <>
                    <b>{L("来源简介 · 未核实","Unverified description")}</b>
                    <p>{p.description}</p>
                  </>
                )}
                {p.complete != null && (
                  <p>{L("联合曲线 ","Bonding curve ")}{p.complete ? L("已完成","Complete") : L("尚未完成","Incomplete")} · 最近交易 {time(p.time)}
                  </p>
                )}
                {p.creator && <p>{L("创建者 ","Creator ")}{p.creator}</p>}
                <div className="links">
                  <Chart p={p} detail />
                  {p.id.startsWith('0x') && <Ecosystem />}
                  {p.url !== 'https://pump.fun/coin/' + p.id && projectLink(p.url) && (
                    <a target="_blank" rel="noreferrer" href={p.url}>{L("查看来源 ","Source ")}<ExternalLink size={15} />
                    </a>
                  )}
                  {p.tx && (
                    <a target="_blank" rel="noreferrer" href={'https://solscan.io/tx/' + p.tx}>
                      创建交易 ↗
                    </a>
                  )}
                  <button onClick={() => copy(location.origin + tokenPath(p.id))}>
                    <Share2 size={16} />{L("复制分享","Copy link")}</button>
                </div>
                {(p.chain === 'Pump.fun' || p.url === 'https://pump.fun/coin/' + p.id) && (
                  <PumpGuide key={'PumpGuide:'+p.id} />
                )}
                {p.id.startsWith('0x')&&<Funds key={'funds:'+p.id} id={p.id} get={get} verify={verify}/>}
                  {p.id.startsWith('0x')&&<WalletNetwork key={'network:'+p.id} id={p.id} get={get} verify={verify}/>}
                  <h3>{L("承诺追踪","Claim history")}</h3>
                {p.id.startsWith('0x') ? (
                  <><LayerClaims key={'LayerClaims:'+p.id} id={p.id} verify={verify} onEvidence={setEvidence}/><TxReview key={'tx:'+p.id} id={p.id}/></>
                ) : (
                  <Claims onEvidence={setEvidence} verify={verify} key={'Claims:'+p.id} id={p.id} tick={db.claims?.checked} />
                )}{' '}
                {!p.id.startsWith('0x') && <Evidence verify={verify} key={'ev' + p.id} id={p.id} />}
                {!p.id.startsWith('0x') && <DNA key={'dna' + p.id} id={p.id} verify={verify} />}
                {p.id.startsWith('0x') ? (
                  <Native key={'Native:'+p.id} id={p.id} verify={verify} />
                ) : (
                  null
                )}
                <h3>{L("个人记录","Notes")}</h3>
                {banner}
                {notes
                  .filter((n) => n.id === p.id)
                  .map((n) => (
                    <div className="note" key={n.at}>
                      <b>{n.text}</b>
                      <p>{L("截止 ","Deadline ")}{n.date} · 个人记录，待核实</p>
                      <a href={safe(n.url) ? n.url : undefined} target="_blank" rel="noreferrer">
                        原文 ↗
                      </a>
                       <button onClick={() => write(notes.filter((x) => x.at !== n.at))}>移除</button>
                    </div>
                  ))}
                <form
                  className="note"
                  key={wallet || 'guest'}
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const n = Object.fromEntries(new FormData(e.target))
                    if (!safe(n.url) || !n.text.trim()) return say('请填写承诺和 HTTPS 来源')
                    if (!(await write([{ ...n, id: p.id, at: Date.now() }, ...notes]))) return
                    e.target.reset()
                    say(wallet ? '个人记录已同步' : '已存到本机')
                  }}
                >
                  <input name="text" required placeholder={L("承诺原文","Original claim")} maxLength="300" />
                  <input type="url" required name="url" maxLength="2048" placeholder="https:// 声明来源" />
                  <input type="date" required name="date" aria-label="截止日期" />
                  <button className="black">
                    <BookmarkPlus size={17} />{L("记录承诺","Save")}</button>
                </form>
              </>
            )}
          </article>
        </div>
      )}
      {msg && <aside>{msg}</aside>}
    </>
  )
}
class AppBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed)
      return (
        <article role="alert">
          <h2>无法安全显示这份数据</h2>
          <p>若刚刚确认过钱包交易，请先检查钱包记录，避免重复提交。</p>
          <a href="/">重新打开首页</a>
        </article>
      )
    return this.props.children
  }
}
createRoot(document.querySelector('#root')).render(
  <AppBoundary>
    <App />
  </AppBoundary>,
)
function LayerClaims({id,verify,onEvidence}){
 const [value,set]=state(null)
 effect(()=>{
  let stopped=false
  onEvidence(null)
  const load=async()=>{
    try{
      const {receipt,versions}=await get('story?q='+id)
      const {snapshot:s,fingerprint}=inspectReceipt(receipt)
      checkFingerprint(fingerprint,productionPin)
      if(s.kind!=='statement'||s.chain!==196||s.token!==id.toLowerCase()||!Array.isArray(s.claims))throw Error()
      if(!stopped){set({s,receipt});onEvidence({id,claims:s.claims,s,receipt,versions})}
    }catch{if(!stopped){set(false);onEvidence(null)}}
  }
  load()
  const t=setInterval(()=>{if(!document.hidden)load()},185000)
  return ()=>{stopped=true;clearInterval(t)}
 },[id])
 if(!value)return <p>{value===null?'正在比对 X Layer 合约与公开声明…':'暂时无法核实声明签名或地址，不计入评分。'}</p>
 const {s,receipt}=value
 return <div className="audit">
 <div className="row"><b>X Layer · 公开声明</b><button onClick={()=>verify(receipt)}>{L("查看签名凭证","View proof")}</button></div>
 <p>{time(s.checked)} · ML-DSA-65 本地验签通过</p>
 <a href={s.source} target="_blank" rel="noreferrer">OKX 合约资料 ↗</a>{' '}
 {safe(s.twitter)&&<a target="_blank" rel="noreferrer" href={s.twitter}>关联 X ↗</a>}
 {s.claims.find(c=>c.profile)?.profile&&<details className="finding"><summary>合约指纹 · {s.claims.find(c=>c.profile).profile.family}</summary>
 <p>交易所在区块的合约代码与已识别版本匹配。具体资金路径见下方交易记录，不代表未来履约。</p>
 <code style={{overflowWrap:'anywhere'}}>{s.claims.find(c=>c.profile).profile.router}</code></details>}
 {s.ratio&&<div className="finding"><b>IXG · 0.4% 回购核验</b><p>已扫描区块 #{s.ratio.start} 至 #{s.ratio.end} · {s.ratio.trades} 笔成交，{s.ratio.buys} 笔发行钱包回购。</p><p>已观察比例 {s.ratio.ratio}% · {s.ratio.met?'该区间达到目标':'该区间暂低于目标'}，全期仍待核实。</p><details><summary>查看计算依据</summary><p>交易总额 {s.ratio.volume} OKB，按 0.4% 应回购 {s.ratio.target} OKB。已核实回购支出 {s.ratio.paid} OKB。</p><p>交易手续费 {s.ratio.fees} OKB，发行钱包领取 {s.ratio.claimed} OKB。买入按投入金额，卖出按净额加两项费用。只计算该交易池通过已识别路由从发行钱包直接买入并转至黑洞的交易。领取与支出可能跨期，不推定资金批次，不影响履约分。</p></details></div>}
 {s.description&&<blockquote>{s.description}</blockquote>}
 <p>{!s.profileRead?'项目资料暂不可用。':''}本次读取 {s.posts} 条含该合约地址的关联原帖。关联账号不代表已核实项目方身份。仅截止前收录、有 UTC 期限、合约地址单列且能核对链上证据的 X 来源参与判定。镜像仅供参考。</p>
 {s.mentions?.map(m=><details key={m.url}><summary>{!m.primary?'第三方线索 · 未计分':m.bound?'合约匹配':'仅关联账号 · 未计分'} · X 原帖</summary><p>{m.text}</p><a href={m.url} target="_blank" rel="noreferrer">打开原帖 ↗</a></details>)}
 {s.records?.map(r=><TxFacts key={r.txid} row={r}/>)}
 {s.state?<p>主网 #{s.state.height} · 供应量 {s.state.supply??'未知'} · owner() {s.state.owner??'未返回'} · paused() {s.state.resume==null?'未知':String(s.state.resume)}</p>:<p>合约读取暂缺，本轮不推断履约。</p>}
 {!s.claims.some(c=>!c.mechanism)&&<p>当前资料中未识别到支持核验的承诺。关注后可接收新增声明提醒。</p>}
 {s.claims.map((c,i)=><div className="finding" key={i}><b>{tr(c.kind)}</b> <mark>{tr(c.status)}</mark><blockquote>{c.quote}</blockquote><p>{c.reason}</p>{c.launch&&<a target="_blank" rel="noreferrer" href={"https://www.oklink.com/x-layer/tx/"+c.launch}>发行交易 ↗ </a>}{c.feeTx&&<a target="_blank" rel="noreferrer" href={"https://www.oklink.com/x-layer/tx/"+c.feeTx}>费用领取 ↗ </a>}{c.sourceTx&&<a target="_blank" rel="noreferrer" href={"https://www.oklink.com/x-layer/tx/"+c.sourceTx}>查看早期分配交易 ↗ </a>}{c.txid&&!c.mechanism&&<a href={'https://www.oklink.com/x-layer/tx/'+c.txid} target="_blank" rel="noreferrer">核对交易 ↗</a>}{c.deadline&&<p>{L("截止 ","Deadline ")}{time(c.deadline)}</p>}<a href={c.source} target="_blank" rel="noreferrer">{c.mechanism?"查看链上来源":"核对原文"} ↗</a></div>)}
 </div>
}
function TxFacts({row}){
 return <div className="finding"><a href={'https://www.oklink.com/x-layer/tx/'+row.txid} target="_blank" rel="noreferrer">X Layer #{row.height} · {short(row.txid)} ↗</a>
 <p>发起地址 {row.sender} · {time(row.time)}</p>
 {row.facts.length===0&&<p>未匹配支持的交易特征。此结果不能证明项目违约。</p>}
 {row.facts.map((f,i)=><div key={i}><b>{f.kind}线索 · {f.amount} 枚</b><p>{f.method} {f.until?'· 最早释放 '+time(f.until):''}</p><p>{f.from} → {f.to}</p></div>)}
 </div>
}
function TxReview({id}){
 const [row,set]=state(null), [busy,spin]=state(false)
 return <div className="mp-intel">
 <h3>销毁、锁仓与回购 · 交易核验</h3><details><summary>如何发布可核验的承诺？</summary><p>用项目关联 X 账号发帖，单独一行写 CA: {id}，另起一行按以下格式填写真实数量、钱包和 UTC 时间。锁仓需注明锁至时间。执行后可在同账号新帖单列 CA 和交易哈希，方便补查。</p><p>我们将销毁 100 枚代币 钱包 0x… 截止 YYYY-MM-DDT00:00Z</p><p>也支持回购或锁仓，锁仓句末加「锁至 YYYY-MM-DDT00:00Z」。转入黑洞地址仅作线索。</p></details>
 <p>粘贴 X Layer 交易哈希，按当前代币合约核对日志。只读查询不影响评分。锁仓识别限支持的时间锁接口，回购识别限同池直接兑换。</p>
 <form className="tx-review" onSubmit={async e=>{
   e.preventDefault()
   const hash=new FormData(e.currentTarget).get('tx').trim()
   if(!/^0x[0-9a-f]{64}$/i.test(hash))return set(false)
   spin(true);set(null)
   try{set(await get('action?q='+id+':'+hash))}catch{set(false)}finally{spin(false)}
 }}>
 <input name="tx" aria-label="X Layer 交易哈希" required maxLength={66} placeholder="0x… 交易哈希"/>
 <button className="black" disabled={busy}>{busy?'核验中…':'核验交易'}</button>
 </form>
 {row===false?<p role="alert">无法核验。请检查哈希、网络和确认数，或稍后重试。</p>:row&&<TxFacts row={row}/>}
 </div>
}
