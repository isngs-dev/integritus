// Production server: serves the built dashboard (dist/) and the /api routes.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handle } from './api.mjs'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' }

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])
  if (url.startsWith('/api/')) return void handle(req, res)
  let file = normalize(join(DIST, url))
  if (!file.startsWith(DIST)) { res.statusCode = 403; return void res.end() }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html') // single-page app
  res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream')
  res.setHeader('cache-control', file.includes(`${join(DIST, 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache')
  createReadStream(file).pipe(res)
}).listen(Number(process.env.PORT) || 8080, () => console.log('Integritus dashboard is running'))
