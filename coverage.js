import {geckoRead} from './gecko.js'
import { fetchJson } from './network.js'
import { pool, pair, marketNumber, poolActivity } from './providers.js'
import { validAddress } from './solana.js'
import { imageSources } from './images.js'
import { uniqueMarkets } from './rank.js'

export function parsePools(page, sol) {
  const tokens = new Map((page.included || []).map(t => [t.id, t.attributes]))
  const images = new Map([...tokens.values()].filter(t => t?.address).map(t => [t.address.toLowerCase(), t.image_url]))
  return page.data.flatMap(item => {
    if (!sol) return pool(item, images) || []
    const ref = item?.relationships?.base_token?.data?.id
    const t = tokens.get(ref), a = item.attributes
    if (!validAddress(t?.address) || ref !== 'solana_' + t.address || !validAddress(a?.address) ||
        typeof t.symbol !== 'string' || !t.symbol.trim()) return []
    return [{
      ...poolActivity(a), id: t.address, chain: 'PumpSwap', symbol: t.symbol.slice(0,80), name: String(t.name || t.symbol).slice(0,256),
      img: imageSources(t.image_url)[0], pool: a.address, url: 'https://dexscreener.com/solana/' + t.address,
      volume: marketNumber(a.volume_usd?.h24), cap: marketNumber(a.market_cap_usd), price: marketNumber(a.base_token_price_usd)
    }]
  })
}
const paths = ['x-layer/pools','x-layer/trending_pools','solana/dexes/pumpswap/pools','x-layer/new_pools']
for(let i=2;i<=10;i++) paths.push('x-layer/pools:'+i,'solana/dexes/pumpswap/pools:'+i)
const cache = new Map()
let pending, next = 0, cursor = 0
async function refresh() {
  const batch = Array.from({length: 3}, () => paths[cursor++ % paths.length])
  const read = url => fetchJson(url,{ signal: AbortSignal.timeout(3800) })
  async function collect(key) {
    try {
      let rows
      if(key === 'dex'){
        const data = await read('https://api.dexscreener.com/latest/dex/search?q=pumpswap')
        rows = data.pairs.filter(p => p.dexId === 'pumpswap').map(pair).filter(Boolean).map(p=>({...p,chain:'PumpSwap'}))
      } else {
        const [path, n='1'] = key.split(':')
        const page = await geckoRead('https://api.geckoterminal.com/api/v2/networks/'+path+'?include=base_token&page='+n)
        rows = parsePools(page, path.startsWith('solana'))
      }
      cache.set(key,{at:Date.now(),rows})
    } catch { /* Keep only recent successful pages, never reset their timestamps. */ }
  }
  await Promise.all([collect('dex'), ...batch.map(async (key,i)=>{
    if(i) await new Promise(resolve=>setTimeout(resolve,i*750))
    await collect(key)
  })])
}
export async function coverage(){
  if(Date.now()>=next && !pending){
    next = Date.now()+60000
    pending = refresh().finally(()=>{pending=null})
  }
  await pending
  const valid=[...cache.values()].filter(p=>Date.now()-p.at<900000)
  return { rows:uniqueMarkets(valid.flatMap(p=>p.rows)), oldest:valid.length?Math.min(...valid.map(p=>p.at)):null,
    pages:valid.length,total:paths.length+1 }
}
