// How a full room behaves: five test connections walk about while one real browser watches, and how many live messages that takes.
// These are only connections made by this script against a throwaway database. The café itself never invents visitors.
import { RealtimeClient } from '@supabase/supabase-js';
import { openHouse, visitor } from './company.mjs';

const h = await openHouse({ port: 5315 }), looks = [], socks = [];
const heads = { f: ['bob', 'sleek', 'waves', 'fringe', 'bun', 'pinned'], m: ['curls', 'afro', 'swept', 'crop', 'coils', 'tousled'] }, fits = { f: ['cardigan', 'dress', 'jacket', 'blouse', 'tee', 'hoodie'], m: ['jumper', 'parka', 'blazer', 'shirt', 'denim', 'tee'] };
const post = async (path, body, token) => (await fetch(h.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();
const count = () => new Promise((done) => { h.server.once('message', (m) => done(m.count)); h.server.send('count'); });
async function someone(name, look) {
  const s = await post('auth/v1/signup', {}), token = s.access_token, win = `load-${name}`.toLowerCase().replace(/\W/g, '-'), ask = (what, q = {}) => post('rest/v1/rpc/cafe', { what, q, win }, token);
  await ask('sign_up', { username: name.toLowerCase().replace(/\W/g, '_'), password: 'only for testing', name, look }); const j = await ask('join', { code: 'HALL' }); if (!j.ok) throw new Error(j.error);
  return { ask, token, arrival: j.arrival };
}
const seconds = async (n, f) => { const c = await count(), t = Date.now(), r = await f(); await new Promise((d) => setTimeout(d, Math.max(0, n * 1000 - (Date.now() - t)))); return [r, ((await count()) - c) / ((Date.now() - t) / 1000)]; };
let walking, knocking;
try {
  const a = await visitor(h, 'Watcher', { width: 1280, height: 720, quality: process.argv[2] ?? 'balanced' }); await a.signUp(); await a.enter();
  const fps = () => a.page.evaluate(() => new Promise((d) => { let n = 0, worst = 0, last = performance.now(); const t = last; const f = (now) => { n++; worst = Math.max(worst, now - last); last = now; now - t < 5000 ? requestAnimationFrame(f) : d(`${(n / 5).toFixed(0)} fps, slowest frame ${worst.toFixed(0)} ms`); }; requestAnimationFrame(f); }));
  await a.walk(4, 2.2); await a.face(0, 3.4); // so that everyone is in view
  await a.page.waitForTimeout(2000); console.log('alone in the room:   ', await fps());
  for (let i = 0; i < 5; i++) {
    const body = i % 2 ? 'm' : 'f', look = { body, head: heads[body][(i >> 1) % 6], fit: fits[body][(i >> 1) % 6], skin: i % 8, hair: i % 7, top: (i * 5) % 12, bottom: i % 5, glasses: '', hat: '', neck: '' };
    const p = await someone(`Test ${i + 1}`, look); looks.push(look);
    const live = new RealtimeClient(`${h.url.replace('http', 'ws')}realtime/v1`, { params: { apikey: 'local' }, accessToken: async () => p.token }); await live.setAuth(); const on = (pass) => new Promise((ok) => { const c = live.channel(`walk:${pass}`, { config: { private: true } }); c.on('broadcast', { event: 'steps' }, () => undefined).subscribe(() => ok(c)); });
    socks.push({ ...p, live, on, own: await on(p.arrival.pass), x: p.arrival.at.x, z: p.arrival.at.z, a: i, n: 0 });
  }
  // everyone listens to everyone, as browsers do
  for (const p of socks) for (const o of socks) if (o !== p) await p.on(o.arrival.pass);
  console.log('people in the room:  ', (await post('rest/v1/rpc/cafe', { what: 'me' })).inside);
  const [, still] = await seconds(5, async () => undefined);
  // small circles in the open floor by the door, sent as the café sends them: bundles twice a second, a report once
  walking = setInterval(() => { for (const p of socks) { const s = []; for (let k = 4; k >= 0; k--) { p.a += 0.15; p.x += Math.cos(p.a) * 0.12; p.z += Math.sin(p.a) * 0.12; s.push([k * 100, p.x, p.z, Math.atan2(Math.cos(p.a), Math.sin(p.a))]); } void p.own.send({ type: 'broadcast', event: 'steps', payload: { n: ++p.n, t: performance.now(), s } }); if (p.n % 2) void p.ask('step', { at: [p.x, p.z, 0, 1.3, p.n] }); } }, 500);
  knocking = setInterval(() => { for (const p of socks) void p.ask('beat'); }, 5000);
  await a.page.waitForTimeout(7000); const [f, busy] = await seconds(5, fps); console.log('six in the room, five walking:', f);
  console.log(`live messages: ${still.toFixed(0)} a second while standing, ${busy.toFixed(0)} with five walking (about ${(busy * 6 / 5).toFixed(0)} with six). The free plan allows 100.`);
  console.log('drawn:', await a.page.evaluate(() => { let n = 0; window.__cafe.three.scene.traverse((o) => { if (o.name === 'Bip01') n++; }); return `${n} people, page memory ${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB`; }));
  await a.page.screenshot({ path: '.shots/full.png' });
  console.log('a seventh person:     is led to', (await someone('Seventh', looks[0])).arrival.room.name); console.log('errors:', a.errors, h.serverLog());
} finally { clearInterval(walking); clearInterval(knocking); for (const p of socks) void p.live.disconnect(); await h.close(); }
process.exit(0);
