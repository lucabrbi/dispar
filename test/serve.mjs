// Static server that mirrors the production headers. usage: serve.mjs <dir> <port> [extra dir mounted at /t]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const [dir, port, extra] = process.argv.slice(2), T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', wasm: 'application/wasm', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webmanifest: 'application/manifest+json', txt: 'text/plain' }
http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'
  const f = p.startsWith('/t/') && extra ? path.join(extra, p.slice(3)) : path.join(dir, p)
  fs.stat(f, (e, s) => { if (e || !s.isFile()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'Content-Type': T[f.split('.').pop()] || 'application/octet-stream', 'Content-Length': s.size, 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(r) }) }).listen(+port, '127.0.0.1')
