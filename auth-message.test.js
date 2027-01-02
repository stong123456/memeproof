import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loginMessage, validateLogin } from './auth-message.js'

test('wallet prompt binds the entire sign-in text to this origin, address, network and short lifetime', () => {
  const origin = 'https://memeproof.fun',
    account = '0x' + '1'.repeat(40),
    nonce = 'a'.repeat(64),
    now = Date.now()
  const message = loginMessage(origin, account, nonce, now)
  const check = (text, time = now) => validateLogin(origin, account, { message: text, nonce }, time)
  check(message)
  for (const wrong of [
    message + '\nOther permission',
    message.replace('196', '1'),
    message.replace(account, 'other'),
    message.replace(origin, 'https://example.org'),
    message.replace(nonce, 'b'.repeat(64)),
    null,
  ])
    assert.throws(() => check(wrong))
  assert.throws(() => check(message, now + 300000))
  assert.throws(() => check(message, now - 61000))
  assert.throws(() => loginMessage(origin, account, nonce + '\n', now))
})
