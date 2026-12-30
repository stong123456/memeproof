// Limit the *decoded* bytes as well as the declared size. RPC responses and
// public profiles are untrusted. No cross-host forwards of API credentials.
export async function readText(response, limit) {
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw Error('外部数据源不可用')
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw Error('外部响应过大')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
export async function fetchText(url, options = {}, limit = 2 * 1024 * 1024) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), ...options, redirect: 'error' })
  return readText(response, limit)
}
export async function fetchJson(...args) {
  return JSON.parse(await fetchText(...args))
}
export async function rpcCall(url, method, params = []) {
  const response = await fetchJson(
    url,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(12000),
    },
    4 * 1024 * 1024,
  )
  if (
    response?.jsonrpc !== '2.0' ||
    response.id !== 1 ||
    response.error ||
    !Object.hasOwn(response, 'result')
  )
    throw Error('节点查询失败')
  return response.result
}
