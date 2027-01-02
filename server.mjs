import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { startApi } from './api.js'

const files = new Map()
const server = createServer(
  { requestTimeout: 20000, headersTimeout: 10000, maxHeaderSize: 16384, connectionsCheckingInterval: 5000 },
  async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' https://web3.okx.com https://gateway.pinata.cloud https://coin-images.coingecko.com https://ipfs.io https://cdn.dexscreener.com data:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    )
    const path = req.url.split('?')[0]
    if (path.startsWith('/api/')) {
      req.url = req.url.slice(4)
      try {
        await handle(req, res)
      } catch {
        if (!res.headersSent) res.statusCode = 500
        res.end()
      }
      return
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405).end()
      return
    }
    const file = path === '/' || /^\/token\/(?:xlayer\/0x[0-9a-fA-F]{40}|solana\/[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(path) ? '/index.html' : path
    if (
      !/^\/(detective\.png|duck-(32|64|180|256|800)\.png|proof\.svg|ixg\.json|hurricane\.json|quantum-cat\.json|mainnet\.json|example\.json|index\.html|logo\.svg|duck\.webp|assets\/[\w-]+\.(css|js))$/.test(
        file,
      )
    ) {
      res.writeHead(404).end()
      return
    }
    try {
      if (!files.has(file)) files.set(file, readFileSync('dist' + file))
      const types = {
        json: 'application/json',
        html: 'text/html; charset=utf-8',
        png: 'image/png',
        svg: 'image/svg+xml',
        webp: 'image/webp',
        css: 'text/css',
        js: 'text/javascript',
      }
      res.setHeader('Content-Type', types[file.split('.').pop()])
      res.setHeader(
        'Cache-Control',
        file.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      )
      res.end(files.get(file))
    } catch {
      res.writeHead(404).end()
    }
  },
)
server.maxRequestsPerSocket = 100
server.maxConnections = 256
const handle = startApi(server)
server.listen(Number(process.env.PORT || 10000), '0.0.0.0')
