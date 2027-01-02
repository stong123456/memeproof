import {history} from './proof-cache.js'
import {usageReport,deploymentReport} from './transparency.js'
import { readDeployment } from './public-proof.js'
import {protocolTick} from './protocol-index.js'
import {archive,indexFlows} from './flow-history.js'
import {walletFeed,walletTick} from './wallet-network.js'
import {funds,trackFunds} from './funds.js'
import {radar} from './radar.js'
import {buybacks} from './buybacks.js'
import {universe} from './universe.js'
import { browse, remember } from './library.js'
import { cat } from './metrics.js'
import { native } from './native.js'
import {geckoRead} from './gecko.js'
import { inspectTx } from './actions.js'
import { layerPromises } from './layer.js'
import { candles } from './candles.js'
import { marketQuote } from './library.js'
import { coverage } from './coverage.js'
import { okxMarket } from './okx.js'
import { metrics, stored, featured } from './metrics.js'
import { dna, personal, sweep } from './intelligence.js'
import { pumpCoin, pool, pair, takeover } from './providers.js'
import { apiHandler } from './http.js'
import { fetchJson, rpcCall } from './network.js'
import { validAddress, mintProof } from './solana.js'
import { inspectReceipt } from './receipt.js'
import { signerInfo } from './seal.js'
import { pool as accountPool } from './cloud.js'
import { createLeague, handleLeague } from './league.js'
import { call as solana } from './trace.js'
import { DatabaseSync } from 'node:sqlite'
import { statement } from './statement.js'
import { signSnapshot } from './seal.js'
import { handleRecheck } from './recheck.js'
import pools from './pools.json' with { type: 'json' }
import { discover } from './discovery.js'
import { stats, activity } from './watchdb.js'
import { publicPosts } from './announcements.js'
import { anchor, portableAnchor } from './anchor.js'
import { readFileSync, readdirSync } from 'node:fs'
import { report } from './report.js'
import { tracker } from './collector.js'
const cache = new Map()
async function read(url) {
  const old = cache.get(url)
  if (old?.until > Date.now()) return old.task
  if (cache.size >= 64) cache.delete(cache.keys().next().value)
  const task = url.startsWith(gecko) ? geckoRead(url) : fetchJson(url)
  cache.set(url, { task, until: Date.now() + (url.startsWith(gecko)?120000:20000) })
  try {
    return await task
  } catch (error) {
    if (cache.get(url)?.task === task) cache.delete(url)
    throw error
  }
}
const rpc = (method, params) => rpcCall('https://rpc.xlayer.tech', method, params)
const dex = 'https://api.dexscreener.com/'
const gecko = 'https://api.geckoterminal.com/api/v2/networks/x-layer/'

async function api(path, q, local = false) {
  if(path==='story'){
    const layer=q.startsWith('0x')
    const data=layer?{receipt:await api('layer',q)}:await api('statement',q)
    if(!data.receipt)return data
    const versions=await history(data.receipt).catch(()=>null)
    return {...data,versions}
  }
  if(path==='usage'){
    const [activity,deployment]=await Promise.all([usageReport().catch(()=>null),deploymentReport(rpc).catch(()=>null)])
    return {activity,deployment}
  }
  if (path === 'candles') return candles(q, async id=>{
    const rows=(await coverage()).rows.filter(p=>p.id===id && p.pool)
    return rows.length?rows:api('search',id)
  })
  // Optional read-only public feeds for demos without the index database. No addresses or user headers.
  if (!accountPool && process.env.MEMEPROOF_PUBLIC_INDEX === '1') {
    if (!q && (path === 'radar' || path === 'wallets')) return read('https://memeproof.fun/api/' + path)
    if (path === 'buybacks' && ['24h','7d','30d','all'].includes(q)) return read('https://memeproof.fun/api/buybacks?q=' + q)
  }
  if(path==='wallets')return walletFeed(accountPool,q.toLowerCase())
  if(path==='funds')return funds(accountPool,rpc,q.toLowerCase())
  if(path==='radar')return radar(accountPool)
  if(path==='buybacks')return buybacks(accountPool,q||'24h')
  if(path==='universe')return universe(rpc)
  if(path==='action'){
    const [id,txid]=q.split(':')
    return inspectTx(id,txid,rpc)
  }
  if (path === 'layer') return layerPromises(q.toLowerCase(),rpc)
  if (path === 'market') return marketQuote(q)
  if (path === 'coverage') return coverage()
  if (path === 'okx') return okxMarket()
  if (['original', 'library', 'quote'].includes(path)) return browse(path, q)
  if (path === 'native' || path === 'dna') {
    const receipt = await (path === 'native' ? readNative(q.toLowerCase()) : dna(q, api, read))
    await remember(receipt).catch(() => console.warn('公开凭证暂存失败'))
    return receipt
  }
  if (path === 'stats') return metrics(await monitor.get())

  if (path === 'statement' && validAddress(q)) {
    const data = await monitor.get(q)
    const snapshot = statement(data)
    return snapshot ? { ...data, receipt: signSnapshot({ ...snapshot, symbol:data.symbol, kind: 'statement' }) } : data
  }
  if (path === 'claims') {
    if (q && !validAddress(q)) throw Error('无效地址')
    return monitor.get(q)
  }
  if (path === 'archive') {
    if (q && /^0x[0-9a-f]{64}$/.test(q)) {
      const receipt = JSON.parse(readFileSync('.local/receipts/' + q + '.json', 'utf8'))
      inspectReceipt(receipt)
      if (receipt.digest !== q) throw Error('归档摘要不匹配')
      return receipt
    }
    return readdirSync('.local/receipts')
      .filter((x) => /^0x[0-9a-f]{64}\.json$/.test(x))
      .map((f) => {
        const r = JSON.parse(readFileSync('.local/receipts/' + f, 'utf8'))
        const p = JSON.parse(r.payload)
        return {
          id: p.mint,
          digest: r.digest,
          checked: p.checked,
          lock: p.wallet.locks?.items.some((x) => x.transaction),
          burn: p.wallet.txs.some((x) => x.burns.length),
        }
      })
      .filter((x) => x.lock || x.burn)
      .sort((a, b) => b.checked - a.checked)
      .slice(0, 12)
  }
  if (path === 'stored' && /^0x[0-9a-f]{64}$/.test(q)) {
    if (accountPool) return (await stored(q)) || {}
    try {
      return JSON.parse(readFileSync('.local/anchors/' + q + '.json', 'utf8'))
    } catch {
      return {}
    }
  }
  if (path === 'transaction') return readDeployment(q, rpc)
  if (path === 'anchor') return anchor(q, rpc)
  if (path === 'watch') return stats(q)
  if (path === 'events') {
    const [id, page] = q.split(':')
    return activity(id, Math.max(0, Number(page) || 0) * 50)
  }
  if (path === 'posts') return publicPosts().filter((p) => p.claims.length)
  if (path === 'report') return report(q, api, rpc, monitor, local)
  if (path === 'proof') {
    if (validAddress(q)) {
      return mintProof(
        await solana('getAccountInfo', [q, { encoding: 'jsonParsed', commitment: 'finalized' }]),
      )
    }
    if (/^0x[a-f0-9]{40}$/i.test(q)) {
      if (Number(await rpc('eth_chainId')) !== 196) throw Error('网络不符')
      const height = await rpc('eth_blockNumber')
      const code = await rpc('eth_getCode', [q, height])
      if (!/^0x(?:[a-fA-F0-9]{2})+$/.test(code)) throw Error('无合约记录')
      return { height: Number(height), size: (code.length - 2) / 2 }
    }
    throw Error('无效地址')
  }
  if (path === 'pump') {
    const a = await read('https://frontend-api-v3.pump.fun/coins/currently-live?limit=50&offset=0')
    return a.map(pumpCoin).filter(Boolean).slice(0, 50)
  }
  if (path === 'block') {
    const [chain, b] = await Promise.all([rpc('eth_chainId'), rpc('eth_getBlockByNumber', ['latest', false])])
    if (Number(chain) !== 196) throw Error('网络不符')
    return { height: Number(b.number), count: b.transactions.length, time: Number(b.timestamp) * 1000 }
  }
  if (path === 'x' || (path === 'search' && /^0x[a-f0-9]{40}$/i.test(q))) {
    let a
    try {
      a = await read(gecko + (path === 'x' ? 'pools' : 'tokens/' + q + '/pools') + '?include=base_token')
    } catch (e) {
      const rows = pools.rows.filter((p) => !q || p.id.toLowerCase() === q.toLowerCase())
      if (!rows.length) throw e
      return rows.map((p) => ({ ...p, directoryTime: pools.time }))
    }
    const images = new Map(
      (a.included || [])
        .filter((t) => t.type === 'token' && t.attributes?.address)
        .map((t) => [t.attributes.address.toLowerCase(), t.attributes.image_url]),
    )
    const selected = new Map()
    for (const item of a.data) {
      const row = pool(item, images)
      if (!row) continue
      const key = row.id.toLowerCase()
      if (q && key !== q.toLowerCase()) continue
      const prev = selected.get(key)
      if (!prev || (row.volume ?? -1) > (prev.volume ?? -1)) selected.set(key, row)
    }
    return [...selected.values()]
  }
  if (path === 'cto') {
    const a = (await read(dex + 'community-takeovers/latest/v1'))
      .filter(
        (x) =>
          x?.chainId === 'solana' && validAddress(x.tokenAddress) && Number.isFinite(Date.parse(x.claimDate)),
      )
      .slice(0, 30)
    if (!a.length) return []
    const pairs = await read(dex + 'tokens/v1/solana/' + a.map((x) => x.tokenAddress).join(','))
    const tokens = pairs.map(pair).filter(Boolean)
    return a.map((x) =>
      takeover(
        x,
        tokens.find((y) => y.id === x.tokenAddress),
      ),
    )
  }
  if (path === 'search' && q && q.length <= 80) {
    const a = validAddress(q)
      ? await read(dex + 'tokens/v1/solana/' + q)
      : (await read(dex + 'latest/dex/search?q=' + encodeURIComponent(q))).pairs
    const rows = a
      .map(pair)
      .filter((x) => x && (!validAddress(q) || x.id === q))
      .slice(0, 60)
    return [...new Map(rows.reverse().map((x) => [x.id, x])).values()].reverse()
  }
  throw Error('请输入有效地址或名称')
}
const nativeCache = new Map()
function readNative(id) {
  const old = nativeCache.get(id)
  if (old?.until > Date.now()) return old.task
  if (nativeCache.size >= 64) nativeCache.delete(nativeCache.keys().next().value)
  const task = native(id, rpc, api).catch((e) => {
    nativeCache.delete(id)
    throw e
  })
  nativeCache.set(id, { task, until: Date.now() + 60000 })
  return task
}
const monitor = tracker(api)
export function startApi(server, local = false) {
  if (accountPool && process.env.RENDER_SERVICE_ID)
    accountPool
      .query('insert into mp.issued(digest,kind) values($1,$2) on conflict do nothing', [
        featured.digest,
        'dna',
      ])
      .catch(() => console.warn('样本计数暂不可用'))
  if (accountPool && process.env.RENDER_SERVICE_ID) {
    Promise.all([remember(cat), remember(featured)]).catch(() => console.warn('案例登记失败'))
    const prune=()=>accountPool.query(`delete from mp.market_history where at_ms < case when cache_key like 'v7:usage:%' then $1::bigint when cache_key like 'v7:%' then $2::bigint else $3::bigint end`,[Date.now()-2*86400000,Date.now()-30*86400000,Date.now()-86400000]).catch(()=>{})
    prune()
    const cleanup=setInterval(prune,3600000)
    cleanup.unref()
    server?.once('close',()=>clearInterval(cleanup))
    const clean = () =>
      accountPool
        .query(
          'delete from mp.token_files f where checked<$1 and not exists(select 1 from mp.anchors a where a.digest=f.digest)',
          [Date.now() - 7 * 86400000],
        )
        .catch(() => console.warn('暂存清理延迟'))
    const timer = setInterval(clean, 3600000)
    timer.unref()
    server?.once('close', () => clearInterval(timer))
  }
  const league = createLeague(new DatabaseSync('.local/league.sqlite'), {
    remote: accountPool,
    projects: () => api('pump'),
    rpc: solana,
  })
  if (accountPool) {
    const scanHistory=()=>{
      walletTick(accountPool,rpc).catch(e=>console.warn('Wallet scan pending',e.code))
      trackFunds(accountPool,rpc).catch(e=>console.warn('Funds pending',e.code))
      protocolTick(accountPool,rpc,archive).catch(err=>console.warn('Index pending',err.code))
      return indexFlows(accountPool,rpc).catch(()=>console.warn('History scan will retry'))
    }
    const backfill=setInterval(scanHistory,60000)
    backfill.unref()
    server?.once('close',()=>clearInterval(backfill))
    scanHistory()
    let index=0
    const warm=async()=>{
      const {rows,hits}=await universe(rpc)
      const ids=rows.length?rows.map(p=>p.id):['0x1ec639bd0da5b45b63f2939fc9b9bf3c36aa98bb']
      const i=index++
      if(i%3===0){
        const result=await accountPool.query("select p.mint from mp.chain_projects p left join mp.observations o on o.mint=p.mint where p.verified and not exists(select 1 from jsonb_array_elements(o.body->'claims') c where c->>'txid'=p.example) order by p.last_block desc limit 5").catch(()=>null)
        if(result?.rows.length)return api('layer',result.rows[(i/3)%result.rows.length].mint)
      }
      const token=i%4===3&&hits.length?hits[Math.floor(i/4)%hits.length].id:ids[(i-Math.floor(i/4))%ids.length]
      await api('layer',token)
    }
    const timer=setInterval(()=>warm().catch(()=>{}),60000)
    timer.unref()
    server?.once('close',()=>clearInterval(timer))
    const poll = () => sweep(api).catch(() => console.warn('提醒采集失败'))
    poll()
    const alerts = setInterval(poll, 60000)
    alerts.unref()
    server?.once('close', () => clearInterval(alerts))
  }
  const settle = () => league.tick().catch(() => console.warn('MemeLeague 采样失败，将在下轮重试'))
  settle()
  const leagueTimer = setInterval(settle, 60000)
  leagueTimer.unref()
  server?.once('close', () => clearInterval(leagueTimer))
  const updateMarkets = () => coverage().catch(() => console.warn('Market refresh delayed'))
  updateMarkets()
  const marketsTimer = setInterval(updateMarkets, 60000)
  marketsTimer.unref()
  server?.once('close', () => clearInterval(marketsTimer))
  const scanX = () => discover().catch(() => {})
  scanX()
  const xTimer = setInterval(scanX, 900000)
  xTimer.unref()
  server?.once('close', () => clearInterval(xTimer))
  monitor.start()
  const timer = setInterval(monitor.start, 60000)
  timer.unref()
  server?.once('close', () => clearInterval(timer))
  return apiHandler({
    api,
    local,
    personal: (req, send, name) => personal(req, send, name, league),
    signer: signerInfo,
    trustCloudflare: process.env.TRUST_CLOUDFLARE === '1',
    league: (req, res, url) => handleLeague(req, res, league, url),
    recheck: (req, res, name) => handleRecheck(req, res, rpc, name === 'anchor' ? portableAnchor : undefined),
  })
}
