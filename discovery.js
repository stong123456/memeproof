import { fetchJson } from './network.js'
import { account, announcements } from './announcements.js'
export async function discover() {
  const profiles = await fetchJson('https://api.dexscreener.com/token-profiles/latest/v1', {
    signal: AbortSignal.timeout(10000),
  })
  let hits = 0
  for (const x of profiles.filter(
    (x) => x.chainId === 'solana' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x.tokenAddress),
  )) {
    for (const link of x.links || []) {
      if (!account(link.url)?.id) continue
      const result = await announcements({ id: x.tokenAddress, twitter: link.url })
      hits += result.posts.length
    }
  }
  return hits
}
