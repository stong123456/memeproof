import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
async function setup(server) {
  const { startApi } = await import('./api.js')
  const file = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {}
  const local = (process.env.MEMEPROOF_LOCAL_MONITOR ?? file.MEMEPROOF_LOCAL_MONITOR) === '1'
  server.middlewares.use('/api', startApi(server.httpServer, local))
}
export default {
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/.local/**'] } },
  plugins: [{ name: 'proof-api', configureServer: setup, configurePreviewServer: setup }],
}
