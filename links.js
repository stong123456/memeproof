export function safeLink(value, hosts) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || value.length > 2048) return false
  try {
    const u = new URL(value)
    return !u.username && !u.password && !u.port && (!hosts || hosts.includes(u.hostname))
  } catch {
    return false
  }
}
export const projectLink = (url) =>
  safeLink(url, [
    'pump.fun',
    'www.pump.fun',
    'dexscreener.com',
    'www.dexscreener.com',
    'www.geckoterminal.com',
    'geckoterminal.com',
    'x.com',
  ])
export const xLink = (url) => safeLink(url, ['x.com'])
