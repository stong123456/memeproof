async function setup(server) {
  const { startApi } = await import('./api.js')
  const local = process.env.MEMEPROOF_LOCAL_MONITOR === '1'
  server.middlewares.use('/api', startApi(server.httpServer, local))
}
export default {
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/.local/**'] } },
  plugins: [{ name: 'proof-api', configureServer: setup, configurePreviewServer: setup }],
}
