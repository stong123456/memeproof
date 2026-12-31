import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMarket } from './okx.js'
import { origin, CAT } from './native.js'
import { route } from './http.js'
test('OKX X Layer source uses hourly volume, not cap, and rejects changed periods', () => {
  const html =
    '<th>1h成交额</th><tr><td><a href="/zh-hans/token/x-layer/' +
    CAT +
    '">量子猫</a></td><td>$2M</td><td>$1K</td><td>$3.2K</td></tr>'
  const [r] = parseMarket(html)
  assert.equal(r.volume1h, 3200)
  assert.equal(r.cap, 2000000)
  assert.throws(() => parseMarket(html.replace('1h', '24h')))
  assert.equal(route('GET', '/native?q=' + CAT).name, 'native')
  assert.equal(route('GET', '/native?q=wrong').error, 400)
})
test('never attribute creation if code was already present', async () => {
  assert.equal(await origin(CAT, 80000000, async (m) => (m === 'eth_getCode' ? '0xab' : [])), null)
})
