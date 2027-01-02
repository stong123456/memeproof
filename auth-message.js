// Both ends must agree on every byte before asking the wallet to sign.
export function loginMessage(origin, address, nonce, issued) {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{64}$/.test(nonce) || !Number.isSafeInteger(issued))
    throw Error('登录请求格式错误')
  return [
    new URL(origin).host + ' wants you to sign in with your Ethereum account:',
    address,
    '',
    'Sign in to MemeProof on X Layer. No transaction or token approval.',
    '',
    'URI: ' + origin,
    'Version: 1',
    'Chain ID: 196',
    'Nonce: ' + nonce,
    'Issued At: ' + new Date(issued).toISOString(),
    'Expiration Time: ' + new Date(issued + 300000).toISOString(),
  ].join('\n')
}

export function validateLogin(origin, address, { nonce, message }, now = Date.now()) {
  const stamp = typeof message === 'string' && /^Issued At: (.+)$/m.exec(message)
  const issued = stamp ? Date.parse(stamp[1]) : NaN
  if (
    loginMessage(origin, address, nonce, issued) !== message ||
    issued > now + 60000 ||
    now >= issued + 300000
  )
    throw Error('登录请求不匹配或已过期，请检查设备时间')
}
