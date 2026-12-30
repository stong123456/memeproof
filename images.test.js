import test from 'node:test'
import assert from 'node:assert/strict'
import { imageSources } from './images.js'
test('token images only load from approved hosts and retry the same CID', () => {
  const cid = 'bafybeieuhmfgowxgjlerq6kw3uihrpyuzfbxufcba7og65ejbez2tcy454'
  assert.deepEqual(imageSources('https://meta.uxento.io/ipfs/' + cid), [
    'https://gateway.pinata.cloud/ipfs/' + cid,
    'https://ipfs.io/ipfs/' + cid,
  ])
  assert.deepEqual(imageSources('https://ipfs.io.bad.example/logo.png'), [])
  assert.deepEqual(imageSources('https://coin-images.coingecko.com/test.png'), [
    'https://coin-images.coingecko.com/test.png',
  ])
})
