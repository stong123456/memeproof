// Browsers can deny access or run out of quota. Do not report a successful
// save in either case. No private keys or wallet permissions are stored here.
export function loadText(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function storeText(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
export function loadRecords(key, fallback) {
  try {
    const data = JSON.parse(loadText('mp:' + key))
    if (!data || typeof data !== 'object' || Array.isArray(data) !== Array.isArray(fallback)) return fallback
    if (Array.isArray(data))
      return data.filter(
        (p) =>
          p &&
          typeof p.id === 'string' &&
          (key === 'notes'
            ? typeof p.text === 'string' && typeof p.url === 'string' && typeof p.date === 'string'
            : typeof p.symbol === 'string' &&
              ['name', 'description', 'url', 'chain', 'img', 'creator', 'dex'].every(
                (k) => p[k] == null || typeof p[k] === 'string',
              )),
      )
    return Object.fromEntries(Object.entries(data).filter(([, value]) => typeof value === 'string'))
  } catch {
    return fallback
  }
}
