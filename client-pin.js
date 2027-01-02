import { issuer } from './specimens.js'

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const configured = import.meta.env.VITE_MEMEPROOF_TRUSTED_FINGERPRINT
async function developmentPin() {
  try {
    const r = await fetch('/api/signer', { redirect: 'error', signal: AbortSignal.timeout(5000) })
    if (r.ok) {
      const { fingerprint } = await r.json()
      if (typeof fingerprint === 'string' && /^0x[0-9a-f]{64}$/.test(fingerprint)) return fingerprint
    }
  } catch {
    // Offline examples remain pinned to their original public signer.
  }
  return issuer
}
// Never discover a trust root from the service on a hosted deployment.
export const pin = configured || (local ? await developmentPin() : issuer)
// Loopback can use the public aggregate feed without a local index database.
export const feedPin = configured || issuer
