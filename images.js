export function imageSources(value) {
  if (typeof value !== 'string' || value.length > 2048) return []
  if (value.startsWith('https://web3.okx.com/cdn/web3/currency/token/')) return [value]
  const cid = value.match(
    /^(?:ipfs:\/\/|https:\/\/[\w.-]+\/ipfs\/)(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{30,110})(?:\?.*)?$/,
  )?.[1]
  if (cid) return ['gateway.pinata.cloud', 'ipfs.io'].map((host) => 'https://' + host + '/ipfs/' + cid)
  return /^https:\/\/(?:cdn\.dexscreener\.com|coin-images\.coingecko\.com|ipfs\.io)\//.test(value)
    ? [value]
    : []
}
