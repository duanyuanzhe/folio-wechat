// Serve the built editor over loopback, both in the checkout and as a LaunchAgent.
// Only Node built-ins are needed in the installed directory.
import { createReadStream, realpathSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const host = '127.0.0.1'
const port = Number(process.env.PORT || 4176)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT 必须是 1 到 65535 之间的整数。')
  process.exit(1)
}

const root = fileURLToPath(new URL('../dist/', import.meta.url))
if (!statSync(join(root, 'index.html'), { throwIfNoEntry: false })?.isFile()) {
  console.error('找不到 dist/index.html，请先运行 npm run build。')
  process.exit(1)
}
const dist = realpathSync(root)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}
const hosts = new Set([host, 'localhost'].map((name) => (port === 80 ? name : name + ':' + port)))

const server = createServer((request, response) => {
  function reject(status) {
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end(String(status))
  }
  if (!hosts.has(request.headers.host)) return reject(403)
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD')
    return reject(405)
  }

  let pathname
  try {
    pathname = decodeURIComponent(request.url.split('?', 1)[0])
  } catch {
    return reject(400)
  }
  if (pathname === '/') pathname = '/index.html'
  const parts = pathname.slice(1).split('/')
  if (
    !pathname.startsWith('/') ||
    /[\\\0]/.test(pathname) ||
    parts.some((part) => !part || part.startsWith('.'))
  )
    return reject(404)
  const type = types[extname(pathname).toLowerCase()]
  if (!type) return reject(404)

  try {
    const file = realpathSync(join(dist, ...parts))
    // Resolving before checking containment prevents symlinks escaping dist.
    if (!file.startsWith(dist + sep)) return reject(404)
    const info = statSync(file)
    if (!info.isFile()) return reject(404)
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Folio-Server': 'FolioWechat',
    })
    if (request.method === 'HEAD') return response.end()
    const stream = createReadStream(file)
    stream.on('error', () => response.destroy())
    response.on('close', () => stream.destroy())
    stream.pipe(response)
  } catch {
    if (response.headersSent) response.destroy()
    else reject(404)
  }
})

server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE' ? `端口 ${port} 已占用，请通过 PORT 指定其他端口。` : error.message,
  )
  process.exitCode = 1
})

server.listen(port, host, () => console.log(`墨页已启动 http://${host}:${port}/`))
