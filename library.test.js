import test from 'node:test'
import assert from 'node:assert/strict'
import { metadata, parseQuote } from './library.js'
import { cat, featured } from './metrics.js'
import { signSnapshot } from './seal.js'
test('library limits index to signed public tokens', () => {
  assert.equal(metadata(cat).symbol, '量子猫')
  assert.equal(metadata(featured).symbol, 'Fartcoin')
  assert.equal(metadata(signSnapshot({ kind: 'passport' })), null)
})
test('quotes reject wrong chain, wrong address and missing price', () => {
  const token = metadata(cat).token
  const html = (chainId) =>
    'appContext = parseData(' +
    JSON.stringify(
      JSON.stringify({
        appContext: {
          initialProps: { latestInfo: { chainId, tokenContractAddress: token, marketCap: '1200' } },
        },
      }),
    ) +
    ')'
  assert.equal(parseQuote(html(196), token).price, null)
  assert.throws(() => parseQuote(html(501), token))
  assert.throws(() => parseQuote(html(196), '0xdead'))
})
test('market details preserve losses and zero, unknown intervals remain missing',()=>{
  const token=metadata(cat).token
  const q={chainId:196,tokenContractAddress:token,change5M:'-4.2',change1H:'0',holders:'312',liquidity:'1200'}
  const html='appContext = parseData('+JSON.stringify(JSON.stringify({appContext:{initialProps:{latestInfo:q}}}))+')'
  const result=parseQuote(html,token)
  assert.deepEqual(result.changes,[-4.2,0,null,null])
  assert.equal(result.holders,312)
  assert.equal(result.liquidity,1200)
})
