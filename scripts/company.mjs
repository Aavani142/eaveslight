// Shared by the multi-visitor checks and screenshots: runs the café with the local stand-in for Supabase and a throwaway database,
// and gives every visitor a browser session of their own (separate cookies, storage and connection).
// With CAFE_SITE=https://… the visitors go to that running site instead. Their accounts are real there: usernames end in the run's tag, printed at the start.
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

async function launch() {
  const args = ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  return chromium.launch({ channel: 'chrome', headless: true, args }).catch(() => chromium.launch({ channel: 'msedge', headless: true, args }));
}
const site = process.env.CAFE_SITE?.replace(/\/*$/, '/'), tag = site ? `_${Date.now().toString(36).slice(-6)}` : '';
export async function openHouse({ port = 5301 } = {}) {
  if (site) { console.log(`      visiting ${site}, usernames end in ${tag}`); const browser = await launch(); return { guests: [], url: site, browser, serverLog: () => '', close: () => browser.close() }; }
  const dir = mkdtempSync(join(tmpdir(), 'eaveslight-'));
  const server = fork('supabase/serve.mjs', [], { env: { ...process.env, PORT: String(port), EAVESLIGHT_DB: join(dir, 'db') }, silent: true });
  let log = ''; server.stderr.on('data', (d) => { log += d; });
  await new Promise((ok, bad) => { server.stdout.on('data', (d) => String(d).includes('open at') && ok()); server.once('exit', (c) => bad(new Error(`The server stopped (${c}): ${log}`))); });
  const browser = await launch(), url = `http://localhost:${port}/`;
  return {
    guests: [], server, url, browser, dir, serverLog: () => log,
    close: async () => { await browser.close(); await new Promise((r) => { server.removeAllListeners('exit'); server.once('exit', r); server.send('stop'); setTimeout(() => server.kill(), 4000).unref(); }); rmSync(dir, { recursive: true, force: true }); },
  };
}

export const until = (page, fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);

export async function visitor(house, name, { width = 1280, height = 720, quality = 'low', mobile = false, look = null, room = '', video = null, storageState } = {}) {
  const context = await house.browser.newContext({ viewport: { width, height }, storageState, ...(mobile ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}), ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}) });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if ((m.type() === 'error' || /WebGL|shader/i.test(m.text())) && !/Clock/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  const v = { name, page, context, errors, username: name.toLowerCase().replace(/\W/g, '_') + tag };
  // one graphics card draws every window, so the others hold still while this one loads
  const hold = (how) => Promise.all(house.guests.filter((g) => g !== v && !g.page.isClosed()).map((g) => g.page.evaluate((h) => window.__cafe?.three.setFrameloop(h), how).catch(() => undefined)));
  v.open = async (q = room ? `&room=${room}` : '') => { await hold('never'); await page.goto(`${house.url}?debug&quality=${quality}${q}`); await page.waitForFunction(() => window.__cafe?.store.getState().phase === 'outside' && window.__cafe.net.getState().me !== undefined, null, { timeout: 60000 }).finally(() => hold('always')); };
  /** Creates the account through the form, as anyone would, and keeps a look. */
  v.signUp = async () => {
    await page.getByRole('button', { name: 'Create an account' }).click();
    await page.getByLabel('What should people call you?').fill(name); await page.getByLabel('Username').fill(v.username); await page.getByLabel('Password').fill('a good long password');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('dialog', { name: 'How you look' }).waitFor();
    if (look) await page.evaluate((l) => window.__cafe.store.getState().setLook(l), look);
    await page.getByRole('button', { name: 'Keep this look' }).click(); await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  v.enter = async () => { await page.getByRole('button', { name: 'Enter the café' }).click(); await page.waitForFunction(() => window.__cafe.store.getState().phase === 'inside', null, { timeout: 40000 }); };
  v.id = () => page.evaluate(() => window.__cafe.net.getState().me?.id);
  v.me = () => page.evaluate(() => { const c = window.__cafe, p = c.player; return { x: p.x, z: p.z, mode: p.mode, heading: p.heading, seat: c.store.getState().seatId, room: c.net.getState().room?.code, status: c.net.getState().status }; });
  /** Where this browser draws somebody else. */
  v.sees = (id) => page.evaluate((i) => { const c = window.__cafe, t = c.tracks.get(i), p = c.net.getState().people[i]; return t && p ? { x: t.x, z: t.z, seat: t.seat, sit: t.sit, name: p.name, look: p.look } : null; }, id);
  /** Walks with the W key held down, steering by turning the camera. */
  v.walk = async (x, z, near = 0.16) => {
    await page.evaluate(([x, z, near]) => { const c = window.__cafe; c.trip = { done: false, legs: c.floor.route(c.player, { x, z }) ?? [{ x, z }], near }; const f = () => { const t = c.trip, g = t.legs[0]; if (!g) { t.done = true; return; } const dx = g.x - c.player.x, dz = g.z - c.player.z; if (Math.hypot(dx, dz) < (t.legs.length === 1 ? t.near : 0.3)) t.legs.shift(); else { c.view.yaw = Math.atan2(dx, dz); c.view.goal = null; } requestAnimationFrame(f); }; f(); }, [x, z, near]);
    await page.keyboard.down('w'); const ok = await until(page, () => window.__cafe.trip.done, null, 30000); await page.keyboard.up('w'); await page.waitForTimeout(250);
    return ok;
  };
  v.face = (x, z, pitch = 0.05) => page.evaluate(([x, z, p]) => { const c = window.__cafe; Object.assign(c.view, { yaw: Math.atan2(x - c.player.x, z - c.player.z), pitch: p, goal: null }); }, [x, z, pitch]);
  /** Walks to a chair and sits in it with E. */
  v.sit = async (seat) => {
    const p = await page.evaluate((id) => { const c = window.__cafe, s = c.world.seats.find((q) => q.id === id), l = c.servePoints; let best = null, d = 9; for (let i = 0; i < 24; i++) for (const r of [0.55, 0.7, 0.85]) { const a = (i / 24) * 6.283, q = { x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r }, way = c.floor.route(c.player, q); if (!way) continue; const e = way[way.length - 1], k = Math.hypot(e.x - s.x, e.z - s.z) + way.length * 0.05; if (k < d) { d = k; best = e; } } return l && { ...best, sx: s.x, sz: s.z }; }, seat);
    await v.walk(p.x, p.z); await v.face(p.sx, p.sz, 0.3);
    if (!(await until(page, (id) => window.__cafe.store.getState().near === id, seat, 4000))) return false;
    await page.keyboard.press('e'); return until(page, () => window.__cafe.player.mode === 'seated', null, 8000);
  };
  house.guests.push(v); await v.open();
  return v;
}
