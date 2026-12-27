import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { openCafe } from './cafe';

// npm start: serves the built site, the accounts and the live rooms from one port
const port = Number(process.env.PORT ?? 4173), site = join(process.cwd(), 'dist') + sep;
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8' };
const small = new Map<string, Buffer>();
const guard = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; connect-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const http = createServer((req, res) => {
  const path = decodeURIComponentSafe(new URL(req.url ?? '/', 'http://x').pathname);
  if (path?.startsWith('/api/')) { void cafe.api(req, res); return; }
  void (async () => {
    if (path === null || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(405).end(); return; }
    const file = normalize(join(site, path === '/' ? 'index.html' : path));
    if (!file.startsWith(site)) { res.writeHead(404).end(); return; }
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) { res.writeHead(404, { 'Content-Type': types['.txt'] }).end('Nothing here.'); return; }
    const type = types[extname(file)] ?? 'application/octet-stream', forever = path.startsWith('/assets/');
    const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
    const head: Record<string, string> = { ...guard, 'Content-Type': type, ETag: tag, 'Cache-Control': forever ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    let body: Buffer = await readFile(file);
    if (/text|json|svg|gltf|octet/.test(type) && /\bgzip\b/.test(String(req.headers['accept-encoding']))) {
      let z = small.get(file + tag); if (!z) small.set(file + tag, (z = gzipSync(body)));
      body = z; head['Content-Encoding'] = 'gzip'; head.Vary = 'Accept-Encoding';
    }
    res.writeHead(200, { ...head, 'Content-Length': String(body.length) }).end(req.method === 'HEAD' ? undefined : body);
  })().catch((e) => { console.error('Could not serve', path, e); if (!res.headersSent) res.writeHead(500); res.end(); });
});
function decodeURIComponentSafe(p: string) { try { return decodeURIComponent(p); } catch { return null; } }

const cafe = openCafe(http, { file: process.env.EAVESLIGHT_DB, trustProxy: process.env.TRUST_PROXY === '1', signups: Number(process.env.EAVESLIGHT_SIGNUPS) || undefined });
http.on('error', (e: NodeJS.ErrnoException) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another number.` : e); process.exit(1); });
http.listen(port, () => {
  console.log(`Eaveslight is open at http://localhost:${port}`);
  for (const n of Object.values(networkInterfaces()).flat()) if (n && n.family === 'IPv4' && !n.internal) console.log(`  on this network: http://${n.address}:${port}`);
});
let closing = false;
const stop = () => { if (closing) return; closing = true; void cafe.close().finally(() => { http.close(() => process.exit(0)); http.closeAllConnections(); }); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('message', (m) => { if (m === 'stop') stop(); });
