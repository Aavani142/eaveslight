// Drives the running café with real keyboard, mouse and touch input.
// node scripts/e2e.mjs [desktop|seats|mobile]   (no argument runs all three in turn)
import { openCafe, waitPhase } from './browser.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); };
const state = (page) => page.evaluate(() => { const w = window.__cafe, s = w.store.getState(), p = w.player, c = w.three.camera.position; return { phase: s.phase, panel: s.panel, near: s.near, seatId: s.seatId, time: s.time, raining: s.raining, music: s.musicOn, sound: s.soundOn, gazing: s.gazing, x: p.x, z: p.z, y: p.y, mode: p.mode, sit: p.sit, heading: p.heading, yaw: w.view.yaw, dist: w.view.dist, cam: [c.x, c.y, c.z] }; });
const place = (page, x, z, tx, tz) => page.evaluate(([x, z, tx, tz]) => Object.assign(window.__cafe.player, { x, z, heading: Math.atan2(tx - x, tz - z) }), [x, z, tx, tz]);
const until = (page, fn, arg, timeout = 6000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
/** Appears within two seconds. */
const seen = (locator) => locator.waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false);
const hold = async (page, key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
/** Watches every frame for the visitor overlapping anything solid. */
const watch = (page) => page.evaluate(() => { const w = window.__cafe; w.worst = 0; const f = () => { if (w.player.mode === 'walking') for (const c of w.world.colliders) { const dx = w.player.x - c.x, dz = w.player.z - c.z; let d; if (c.type === 'circle') d = Math.hypot(dx, dz) - c.r; else { const k = Math.cos(c.rot), s = Math.sin(c.rot), lx = Math.abs(dx * k - dz * s) - c.hw, lz = Math.abs(dx * s + dz * k) - c.hd; d = lx < 0 && lz < 0 ? Math.max(lx, lz) : Math.hypot(Math.max(lx, 0), Math.max(lz, 0)); } w.worst = Math.max(w.worst, 0.22 - d); } requestAnimationFrame(f); }; f(); });

async function enter(page) {
  await waitPhase(page, 'outside');
  await page.getByRole('button', { name: 'Enter the café' }).click();
  const walked = await until(page, () => window.__cafe.store.getState().phase === 'entering');
  await waitPhase(page, 'inside', 20000);
  return walked;
}

async function desktop() {
  const c = await openCafe({ width: 1280, height: 720, port: 5201 }), { page } = c;
  await waitPhase(page, 'outside');
  check('no sound before the visitor asks', !(await page.evaluate(() => window.__cafe.audio.running)));
  check('Enter walks in through the door', await enter(page));
  await watch(page);
  let a = await state(page);
  await hold(page, 'w', 700); let b = await state(page);
  check('W walks away from the camera', b.z < a.z - 0.4, `${a.z.toFixed(2)} to ${b.z.toFixed(2)}`);
  check('character turns to face travel', Math.cos(b.heading) < -0.8);
  await hold(page, 'ArrowDown', 600); a = await state(page);
  check('arrow keys walk back', a.z > b.z + 0.25);
  check('character turned round', Math.cos(a.heading) > 0.6);
  await hold(page, 'w', 3500); a = await state(page);
  check('the long table blocks the way', a.z > -0.9 && a.z < 1, `z ${a.z.toFixed(2)}`);
  await place(page, -3, 3.3, -9, 3.3); await page.evaluate(() => { window.__cafe.view.yaw = -Math.PI / 2; });
  await hold(page, 'w', 1500); a = await state(page);
  check('the reception counter blocks the way', a.x > -3.7, `x ${a.x.toFixed(2)}`);
  await page.evaluate(() => { window.__cafe.view.yaw = 0; }); await hold(page, 'w', 2200); a = await state(page);
  check('walls block the way', a.z < 5.81 && a.z > 5, `z ${a.z.toFixed(2)}`);
  await place(page, 4.3, -2, 9, -2); await page.evaluate(() => { window.__cafe.view.yaw = Math.PI / 2; });
  await hold(page, 'w', 1300); a = await state(page);
  check('stepping up into the library', a.y > 0.3, `floor ${a.y.toFixed(2)}`);

  a = await state(page);
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(700, 330, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
  b = await state(page); check('dragging turns the camera', Math.abs(b.yaw - a.yaw) > 0.5);
  await page.mouse.wheel(0, -300); await page.waitForTimeout(300); a = await state(page);
  check('scrolling zooms', a.dist < b.dist - 0.3);

  // wander at random and make sure nothing is ever walked through
  await place(page, 0, 2.75, 0, 0);
  for (const k of ['a', 'w', 'd', 's', 'd', 'w', 'a', 's', 'w', 'a']) { await page.keyboard.down('Shift'); await hold(page, k, 650); await page.keyboard.up('Shift'); }
  check('never inside furniture', (await page.evaluate(() => window.__cafe.worst)) < 0.02, `deepest overlap ${(await page.evaluate(() => window.__cafe.worst)).toFixed(4)} m`);
  const cam = (await state(page)).cam;
  check('camera stays in the room', Math.abs(cam[0]) < 9 && Math.abs(cam[2]) < 6);

  const go = async (x, z, tx, tz, id) => { await place(page, x, z, tx, tz); return until(page, (i) => window.__cafe.store.getState().near === i, id); };
  check('reception offers itself', await go(-3.55, 3.0, -4.2, 3, 'reception'));
  check('its label shows', await seen(page.getByRole('button', { name: 'Ring the bell' })));
  await page.keyboard.press('e');
  check('E opens reception', await seen(page.getByRole('dialog', { name: 'Reception' })));
  await page.getByText('Late', { exact: true }).click(); await page.getByText('Keep it raining').click(); b = await state(page);
  check('changing the light and the rain', b.time === 'night' && !b.raining);
  await hold(page, 'w', 300); a = await state(page); check('walking pauses while reading', Math.hypot(a.x - b.x, a.z - b.z) < 0.02);
  await page.keyboard.press('Escape'); check('Escape closes it', (await state(page)).panel === null);
  await page.evaluate(() => { window.__cafe.store.getState().setTime('dusk'); window.__cafe.store.getState().setRaining(true); });

  check('bookcase offers itself', await go(7.9, -2.2, 8.8, -2.2, 'books')); await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Low Water' }).click();
  check('choosing a book opens it', await seen(page.getByRole('heading', { name: 'Low Water' })));
  await page.getByRole('button', { name: 'Put it back' }).click(); check('and it goes back', (await state(page)).panel === null);
  check('stove offers itself', await go(7.3, 2.7, 8, 2.8, 'stove')); await page.keyboard.press('e');
  check('a log goes on', await seen(page.getByText('The log catches')));
  check('cat offers itself', await go(-1.6, -4.95, -1.6, -5.6, 'cat')); await page.keyboard.press('e');
  check('the cat purrs', await seen(page.getByText('She stretches')));

  await page.keyboard.press('m'); check('M turns sound on', await until(page, () => window.__cafe.audio.running));
  await until(page, () => window.__cafe.audio.played > 1.2); const loud = await page.evaluate(() => window.__cafe.audio.level()); check('ambience is audible', loud > 0.001, loud.toFixed(4));
  await page.getByRole('button', { name: 'Sound', exact: true }).click(); await page.getByLabel('Everything').fill('0'); await page.waitForTimeout(1000);
  const quiet = await page.evaluate(() => window.__cafe.audio.level()); check('the volume slider works', quiet < loud * 0.1, quiet.toFixed(5));
  await page.getByLabel('Everything').fill('0.8'); await page.getByRole('button', { name: 'Done' }).click();
  await page.evaluate(() => { for (const ch of ['room', 'rain']) window.__cafe.store.getState().setVolume(ch, 0); });
  check('record player offers itself', await go(7.75, 4.3, 8.4, 5.05, 'record')); await page.keyboard.press('e'); await page.waitForTimeout(1800);
  let music = 0; for (let i = 0; i < 3; i++) music = Math.max(music, await page.evaluate(() => window.__cafe.audio.level()));
  check('the record plays', (await state(page)).music && music > 0.001, music.toFixed(4));
  await page.keyboard.press('e'); check('and stops', !(await state(page)).music);
  await page.keyboard.press('m'); check('M mutes', await until(page, () => !window.__cafe.audio.running));

  await page.getByRole('button', { name: 'Help' }).click(); check('help opens', await seen(page.getByRole('dialog', { name: 'Help' }))); await page.keyboard.press('Escape');
  check('door offers itself', await go(0, 5.2, 0, 6, 'door')); await page.keyboard.press('e');
  await waitPhase(page, 'outside'); check('the door leads back outside', await seen(page.getByRole('heading', { name: 'Eaveslight' })));
  check('and the café can be entered again', await enter(page));
  finish(c);
}

async function seats() {
  const c = await openCafe({ width: 960, height: 540, port: 5202, query: '&quality=low' }), { page } = c;
  await waitPhase(page, 'outside'); await page.evaluate(() => window.__cafe.store.getState().setPhase('inside'));
  await page.mouse.click(480, 100);
  const ids = await page.evaluate(() => window.__cafe.world.seats.map((s) => s.id));
  const bad = [];
  for (const id of ids) {
    // stand somewhere this seat is the nearest thing, then use the real key
    const near = await page.evaluate(async (id) => {
      const w = window.__cafe, seat = w.world.seats.find((s) => s.id === id);
      const frame = () => new Promise(requestAnimationFrame);
      const clear = (x, z) => w.world.colliders.every((c) => { const dx = x - c.x, dz = z - c.z; if (c.type === 'circle') return Math.hypot(dx, dz) > c.r + 0.23; const k = Math.cos(c.rot), s = Math.sin(c.rot); return Math.hypot(Math.max(Math.abs(dx * k - dz * s) - c.hw, 0), Math.max(Math.abs(dx * s + dz * k) - c.hd, 0)) > 0.23; });
      for (const d of [0.55, 0.7, 0.85, 1]) for (let a = 0; a < 6.28; a += 0.4) {
        const x = seat.x + Math.sin(a) * d, z = seat.z + Math.cos(a) * d;
        if (!clear(x, z)) continue;
        Object.assign(w.player, { x, z, heading: Math.atan2(-Math.sin(a), -Math.cos(a)) }); await frame(); await frame();
        if (w.store.getState().near === id) return true;
      }
      return false;
    }, id);
    if (!near) { bad.push(`${id} not offered`); continue; }
    await page.keyboard.press('e');
    if (!(await until(page, (i) => window.__cafe.player.mode === 'seated' && window.__cafe.store.getState().seatId === i, id, 4000))) { bad.push(`${id} did not sit`); continue; }
    if (id === 'bench:1') { await page.keyboard.press('f'); await page.waitForTimeout(300); if (!(await state(page)).gazing) bad.push('gaze'); await page.keyboard.press('f'); }
    if (id.startsWith('small')) await hold(page, 'w', 200); else await page.keyboard.press('e'); // walking off also stands you up
    if (!(await until(page, () => window.__cafe.player.mode === 'walking', null, 4000))) bad.push(`${id} did not stand`);
  }
  check(`sat in and stood up from all ${ids.length} seats`, bad.length === 0, bad.join('; '));
  finish(c);
}

async function mobile() {
  const c = await openCafe({ width: 390, height: 844, mobile: true, port: 5203 }), { page } = c;
  await enter(page);
  let a = await state(page);
  const pad = await page.locator('.stick').boundingBox(), cdp = await page.context().newCDPSession(page);
  const x = pad.x + pad.width / 2, y = pad.y + pad.height / 2;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [{ x, y, id: 1 }]); await touch('touchMove', [{ x, y: y - 44, id: 1 }]); await page.waitForTimeout(800);
  let b = await state(page); check('the thumb pad walks', b.z < a.z - 0.4, `${a.z.toFixed(2)} to ${b.z.toFixed(2)}`);
  await touch('touchStart', [{ x, y: y - 44, id: 1 }, { x: 300, y: 300, id: 2 }]); await touch('touchMove', [{ x, y: y - 44, id: 1 }, { x: 220, y: 300, id: 2 }]); await page.waitForTimeout(250);
  a = await state(page); check('looking works while walking', Math.abs(a.yaw - b.yaw) > 0.2);
  await touch('touchEnd', []); await page.waitForTimeout(500);
  a = await state(page); await page.waitForTimeout(300); b = await state(page); check('letting go stops', Math.hypot(a.x - b.x, a.z - b.z) < 0.05);
  await touch('touchStart', [{ x: 150, y: 300, id: 1 }, { x: 250, y: 300, id: 2 }]); await touch('touchMove', [{ x: 110, y: 300, id: 1 }, { x: 290, y: 300, id: 2 }]); await touch('touchEnd', []); await page.waitForTimeout(200);
  a = await state(page); check('pinching zooms', a.dist < b.dist - 0.3);
  await place(page, 0, -3.4, 0, -4); await until(page, () => window.__cafe.store.getState().near?.startsWith('window-chair'));
  await page.getByRole('button', { name: 'Sit facing the canal' }).tap();
  check('tapping sits down', await until(page, () => window.__cafe.player.mode === 'seated'));
  await page.screenshot({ path: '.shots/m_seated.png' });
  await page.getByRole('button', { name: 'Look out at the rain' }).tap(); await page.waitForTimeout(1500); check('tapping looks outside', (await state(page)).gazing);
  await page.getByRole('button', { name: 'Stand up' }).tap(); check('tapping stands up', await until(page, () => window.__cafe.player.mode === 'walking'));
  const fits = () => page.evaluate(() => [...document.querySelectorAll('button, dialog')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }));
  for (const p of ['reception', 'books', 'sound', 'help']) { await page.evaluate((p) => window.__cafe.store.getState().openPanel(p), p); await page.waitForTimeout(350); check(`${p} panel fits the screen`, await fits()); await page.screenshot({ path: `.shots/m_${p}.png` }); await page.evaluate(() => window.__cafe.store.getState().openPanel(null)); }
  finish(c);
}

let open = [];
function finish(c) { const errors = [...new Set(c.errors)].filter((e) => /^error|^Error|^\w*Error/.test(e)); check('no errors in the console', errors.length === 0, errors.join(' | ').slice(0, 400)); open.push(c); }

import { mkdirSync } from 'node:fs';
mkdirSync('.shots', { recursive: true });
const runs = { desktop, seats, mobile };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(runs)) {
  console.log(`\n${name}`);
  try { await runs[name](); } catch (e) { failed++; console.log('FAIL ', e.message.slice(0, 600)); }
  for (const c of open) await c.close(); open = [];
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
