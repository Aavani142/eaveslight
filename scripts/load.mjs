// How a full room behaves: eleven test connections walk about while one real browser watches.
// These are only connections made by this script against a throwaway server. The café itself never invents visitors.
import { io } from 'socket.io-client';
import { openHouse, visitor } from './company.mjs';

const h = await openHouse({ port: 5315 }), looks = [], socks = [];
const heads = { f: ['bob', 'sleek', 'waves', 'fringe', 'bun', 'pinned'], m: ['curls', 'afro', 'swept', 'crop', 'coils', 'tousled'] }, fits = { f: ['cardigan', 'dress', 'jacket', 'blouse', 'tee', 'hoodie'], m: ['jumper', 'parka', 'blazer', 'shirt', 'denim', 'tee'] };
try {
  const a = await visitor(h, 'Watcher', { width: 1280, height: 720, quality: process.argv[2] ?? 'balanced' }); await a.signUp(); await a.enter();
  const fps = () => a.page.evaluate(() => new Promise((d) => { let n = 0, worst = 0, last = performance.now(); const t = last; const f = (now) => { n++; worst = Math.max(worst, now - last); last = now; now - t < 5000 ? requestAnimationFrame(f) : d(`${(n / 5).toFixed(0)} fps, slowest frame ${worst.toFixed(0)} ms`); }; requestAnimationFrame(f); }));
  await a.walk(4, 2.2); await a.face(0, 3.4); // so that everyone is in view
  await a.page.waitForTimeout(3000); console.log('alone in the room:   ', await fps());
  let bytes = 0, packets = 0;
  for (let i = 0; i < 11; i++) {
    const body = i % 2 ? 'm' : 'f', look = { body, head: heads[body][(i >> 1) % 6], fit: fits[body][(i >> 1) % 6], skin: i % 8, hair: i % 7, top: (i * 5) % 12, bottom: i % 5, glasses: '', hat: '', neck: '' };
    const r = await fetch(`${h.url}api/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: `load_${i}`, password: 'only for testing', name: `Test ${i + 1}`, look }) });
    const s = io(h.url, { extraHeaders: { cookie: r.headers.get('set-cookie').split(';')[0] }, transports: ['websocket'], forceNew: true }); await new Promise((ok) => s.once('connect', ok));
    const j = await s.emitWithAck('join', { code: 'HALL' }); if (!j.ok) throw new Error(j.error); looks.push(look); socks.push({ s, x: j.arrival.at.x, z: j.arrival.at.z, a: i });
    if (i === 0) s.io.engine.on('packet', (p) => { bytes += p.data?.length ?? 1; packets++; });
  }
  const extra = await (async () => { const [r, c] = [await fetch(`${h.url}api/me`), 0]; return (await r.json()).inside + c; })(); console.log('people in the room:  ', extra);
  // small circles in the open floor by the door
  const walk = setInterval(() => { for (const p of socks) { p.a += 0.12; p.x += Math.cos(p.a) * 0.1; p.z += Math.sin(p.a) * 0.1; p.s.volatile.emit('move', [p.x, p.z, Math.atan2(Math.cos(p.a), Math.sin(p.a)), 1.3]); } }, 80);
  await a.page.waitForTimeout(9000); bytes = packets = 0; const t = Date.now(); console.log('twelve, all walking: ', await fps());
  console.log(`each visitor receives ${(bytes / 1024 / ((Date.now() - t) / 1000)).toFixed(1)} KB/s in ${(packets / ((Date.now() - t) / 1000)).toFixed(0)} messages a second`);
  console.log('drawn:', await a.page.evaluate(() => { let n = 0; window.__cafe.three.scene.traverse((o) => { if (o.name === 'Bip01') n++; }); return `${n} people, page memory ${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB`; }));
  await a.page.screenshot({ path: '.shots/full.png' });
  const full = await visitorsRefused(); console.log('a thirteenth person:  ', full);
  clearInterval(walk); console.log('errors:', a.errors, h.serverLog());
} finally { for (const p of socks) p.s.disconnect(); await h.close(); }
async function visitorsRefused() {
  const r = await fetch(`${h.url}api/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'thirteen', password: 'only for testing', name: 'Thirteen', look: looks[0] }) });
  const s = io(h.url, { extraHeaders: { cookie: r.headers.get('set-cookie').split(';')[0] }, transports: ['websocket'], forceNew: true }), j = await s.emitWithAck('join', { code: 'HALL' }); s.disconnect(); return `is led to “${j.arrival?.room.name}”`;
}
process.exit(0);
