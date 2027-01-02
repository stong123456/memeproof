import { specimens } from './specimens.js'
import {sample} from './samples.js'
import { pool } from './cloud.js'
import { cat, featured } from './metrics.js'
import { inspectReceipt } from './receipt.js'
import { fetchText } from './network.js'
import { validAddress } from './solana.js'
import { marketNumber } from './providers.js'
import { imageSources } from './images.js'
export function metadata(receipt) {
  const { snapshot: s, fingerprint } = inspectReceipt(receipt)
  if (fingerprint !== '0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9') return null
  const native = s.kind === 'native' && s.chain === 196 && /^0x[\da-f]{40}$/i.test(s.token)
  if (!native && !(s.kind === 'dna' && validAddress(s.mint) && s.projects?.[0]?.mint === s.mint)) return null
  return {
    digest: receipt.digest,
    token: native ? s.token : s.mint,
    symbol: (native ? s.symbol : s.projects[0].symbol).trim(),
    kind: s.kind,
    checked: s.checked,
  }
}
export async function remember(receipt) {
  if (!pool || !process.env.RENDER_SERVICE_ID) return
  const m = metadata(receipt)
  if (!m) return
  await pool.query('insert into mp.token_files values($1,$2,$3,$4,$5,$6) on conflict do nothing', [
    m.digest,
    m.token,
    m.symbol,
    m.kind,
    m.checked,
    receipt,
  ])
}
const initial = [cat, featured].map((file) => {
  const entry = metadata(file)
  const deployment = specimens.find((item) => item.digest === entry.digest)
  if (!deployment) return entry
  const { txid, addr, block } = deployment
  return { ...entry, txid, addr, block }
})
export async function library() {
  if (!pool) return initial
  const { rows } = await pool.query(
    'select f.digest,token,symbol,kind,checked::float8 as checked,addr,txid,block::float8 as block from mp.token_files f join mp.anchors a using(digest) order by block desc',
  )
  return [
    ...initial.map((r) => rows.find((x) => x.digest === r.digest) || r),
    ...rows.filter((r) => !initial.some((x) => x.digest === r.digest)),
  ]
}
async function file(digest) {
  if (cat.digest === digest) return cat
  if (featured.digest === digest) return featured
  const { rows } = await pool.query(
    'select receipt from mp.token_files join mp.anchors using(digest) where digest=$1',
    [digest],
  )
  if (!rows.length) throw Error()
  return rows[0].receipt
}
export function parseQuote(html, token) {
  const str = html.match(/appContext\s*=\s*parseData\(("(?:[^"\\]|\\.)*")/)?.[1]
  const props = JSON.parse(JSON.parse(str)).appContext.initialProps
  const q = props.latestInfo
  const evm = token.startsWith('0x')
  if (
    evm
      ? String(q.chainId) !== '196' || q.tokenContractAddress.toLowerCase() !== token.toLowerCase()
      : String(q.chainId) !== '501' || q.tokenContractAddress !== token
  )
    throw Error()
  const overview=props.overViewInfo?.data
  const img = imageSources(q.tokenLogoUrl || q.tokenLargeLogoUrl)[0]
  return {
    profile:evm?publicProfile(overview,q):undefined,
    img,
    symbol: typeof q.tokenSymbol==='string'?q.tokenSymbol.slice(0,80):undefined,
    name: typeof q.tokenName==='string'?q.tokenName.slice(0,160):undefined,
    top10: marketNumber(q.top10HoldAmountPercentage),
    holders: marketNumber(q.holders),
    liquidity: marketNumber(q.liquidity),
    changes: [q.change5M,q.change1H,q.change4H,q.change].map(n =>
      (typeof n === 'number' || (typeof n === 'string' && n.trim())) && Number.isFinite(Number(n)) ? Number(n) : null),
    price: marketNumber(q.price),
    cap: marketNumber(q.marketCap),
    volume: marketNumber(q.volume),
    at: Date.now(),
  }
}
const cache = new Map()
export async function browse(name, digest) {
  if (name === 'library') return library()
  const receipt = await file(digest)
  if (name === 'original') return receipt
  const { token } = metadata(receipt)
  return marketQuote(token)
}
let active = 0
export async function marketQuote(token) {
  if (/^0x/i.test(token)) token = token.toLowerCase()
  const prev = cache.get(token)
  if (prev?.until > Date.now()) return prev.task
  const url =
    'https://web3.okx.com/zh-hans/token/' + (token.startsWith('0x') ? 'x-layer' : 'solana') + '/' + token
  if (active >= 5) return {}
  active++
  const task = fetchText(url,{signal:AbortSignal.timeout(5000)})
    .then((html) => {const q=parseQuote(html, token);sample(token,q);return q})
    .catch(() => ({}))
    .finally(() => active--)
  if (cache.size >= 128) cache.delete(cache.keys().next().value)
  cache.set(token, { task, until: Date.now() + 60000 })
  return task
}

function publicProfile(v,q){
  const parts=[v?.socialMedia,v?.tokenThirdPartInfo,v?.basicInfo,q.tokenThirdPartInfo]
  const fields={}
  function visit(o,level){
    if(!o || typeof o!=='object' || level>3)return
    for(const [k,val] of Object.entries(o)){
      if(typeof val==='string' && val && /^(description|desc|tokenDesc|tokenDescription|introduction|twitter|twitterUrl|xUrl|website|websiteUrl|officialWebsite|telegram|telegramUrl|socialUrl|link|url|about|projectDesc)$/i.test(k)) fields[k]=val.slice(0,3500)
      else if(typeof val==='object')visit(val,level+1)
    }
  }
  parts.forEach(p=>visit(p,0))
  return fields
}
