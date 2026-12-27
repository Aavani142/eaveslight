// Serves the built café (dist-local) together with the local stand-in for Supabase, from one port. For trying it out and for the checks.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { openLocal } from './local.mjs';

const port = Number(process.env.PORT ?? 4173), site = join(process.cwd(), 'dist-local') + sep;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8' };
let supabase;
const http = createServer(async (req, res) => {
  if (supabase.isMine(req.url)) return void supabase.web(req, res);
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = normalize(join(site, path === '/' ? 'index.html' : path));
    if (!file.startsWith(site) || !(await stat(file)).isFile()) throw new Error('none');
    const body = await readFile(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' }).end(body);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Nothing here.'); }
});
supabase = await openLocal(http, { dir: process.env.EAVESLIGHT_DB ?? 'data/local-start' });
http.listen(port, () => {
  console.log(`The café is open at http://localhost:${port}`);
  for (const n of Object.values(networkInterfaces()).flat()) if (n?.family === 'IPv4' && !n.internal) console.log(`Network: http://${n.address}:${port}`);
});
const stop = async () => { await supabase.close(); http.closeAllConnections(); http.close(() => process.exit(0)); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); process.on('message', (m) => { if (m === 'stop') void stop(); else if (m === 'count') process.send({ count: supabase.count.sent }); });
