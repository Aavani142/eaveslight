// Drives the running café with real keyboard, mouse and touch input.
// node scripts/e2e.mjs [desktop|visit|seats|mobile]   (no argument runs all of them in turn)
import { openCafe, waitPhase } from './browser.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`); };
const state = (page) => page.evaluate(() => { const w = window.__cafe, s = w.store.getState(), p = w.player, c = w.three.camera.position; return { phase: s.phase, panel: s.panel, near: s.near, seatId: s.seatId, time: s.time, raining: s.raining, music: s.musicOn, sound: s.soundOn, gazing: s.gazing, eyes: s.firstPerson, activity: s.activity, service: s.service, pitch: w.view.pitch, x: p.x, z: p.z, y: p.y, mode: p.mode, sit: p.sit, heading: p.heading, yaw: w.view.yaw, dist: w.view.dist, cam: [c.x, c.y, c.z] }; });
const place = (page, x, z, tx, tz) => page.evaluate(([x, z, tx, tz]) => Object.assign(window.__cafe.player, { x, z, heading: Math.atan2(tx - x, tz - z) }), [x, z, tx, tz]);
const until = (page, fn, arg, timeout = 6000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
/** Waits out the stutter of a cold start: ten quick frames in a row. */
const settled = (page) => page.evaluate(() => new Promise((done) => { let last = performance.now(), n = 0; const f = (t) => { n = t - last < 70 ? n + 1 : 0; last = t; n > 10 ? done() : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
/** Waits until the camera has come to rest, however slowly this computer is drawing. */
const still = (page) => page.evaluate(() => new Promise((done) => { const c = window.__cafe.three.camera.position; let last = c.clone(), n = 0; const f = () => { n = c.distanceTo(last) < 0.0015 ? n + 1 : 0; last = c.clone(); n > 15 ? done() : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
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
  await page.waitForTimeout(600); await still(page); // the blink from the doorway into your own eyes
  let a = await state(page);
  check('you arrive looking through your own eyes', a.eyes && Math.hypot(a.cam[0] - a.x, a.cam[2] - a.z) < 0.4 && a.cam[1] > 1.4);
  // every frame: if the head is undrawn, the camera must be inside it or the blink must be covering the screen
  await page.evaluate(() => { const w = window.__cafe; w.headless = 0; w.frames = 0; const el = document.querySelector('.blink'); let was = w.view.eyes; const f = () => { const c = w.three.camera.position, out = Math.hypot(c.x - w.player.x, c.z - w.player.z) > 0.4; w.frames++; if ((w.view.eyes || was) && out && !w.store.getState().gazing && !w.view.gaze && Number(el.style.opacity) < 0.95) w.headless++; was = w.view.eyes; requestAnimationFrame(f); }; f(); });
  for (let i = 0; i < 4; i++) { await page.keyboard.press('v'); await page.waitForTimeout(800); }
  { const h = await page.evaluate(() => [window.__cafe.headless, window.__cafe.frames]); check('changing view never shows you without a head', h[0] === 0 && h[1] > 20, `${h[0]} of ${h[1]} frames`); }
  await page.keyboard.press('v'); await page.waitForTimeout(1300); a = await state(page);
  check('V steps back to see yourself', !a.eyes && Math.hypot(a.cam[0] - a.x, a.cam[2] - a.z) > 1.2);
  await watch(page);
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
  await page.keyboard.down('w'); await until(page, () => window.__cafe.player.y > 0.3); await page.keyboard.up('w'); a = await state(page);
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

async function visit() {
  const c = await openCafe({ width: 1280, height: 720, port: 5204, query: '&quality=low' }), { page } = c;
  await waitPhase(page, 'outside');
  // without a server behind it the café still opens, for one
  await page.getByRole('button', { name: 'Change your look' }).click(); await page.getByRole('tab', { name: 'Clothes' }).click(); await page.getByLabel('Mustard').first().check({ force: true });
  check('the mirror changes what you wear', await page.evaluate(() => window.__cafe.store.getState().look.top === 6)); await page.getByRole('button', { name: 'Keep this look' }).click();
  await page.evaluate(() => window.__cafe.store.getState().setPhase('inside')); await settled(page); await page.waitForTimeout(1000);
  const spot = (x, z, yaw) => page.evaluate(([x, z, y]) => { const w = window.__cafe; Object.assign(w.player, { x, z, heading: y }); Object.assign(w.view, { yaw: y, pitch: 0.06, goal: null }); }, [x, z, yaw]);

  let a = await state(page); await hold(page, 'w', 600); let b = await state(page);
  check('W walks where you look', b.z < a.z - 0.4);
  await hold(page, 's', 600); a = await state(page); check('S steps back without turning round', a.z > b.z + 0.25 && Math.cos(a.heading) < -0.8);
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(760, 340, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200); b = await state(page);
  check('dragging looks around', Math.abs(b.yaw - a.yaw) > 0.3 && b.pitch > a.pitch + 0.05);
  await page.mouse.click(640, 300); const locked = await until(page, () => !!document.pointerLockElement, null, 2500);
  check('a click hands the mouse to your eyes', locked);
  if (locked) { a = await state(page); await page.mouse.move(740, 300, { steps: 4 }); await page.waitForTimeout(200); b = await state(page); check('and moving it looks around', Math.abs(b.yaw - a.yaw) > 0.1); }

  await spot(-2.9, 2.75, 2.8); await until(page, () => window.__cafe.store.getState().near === 'small-0-w:0'); await page.keyboard.press('e');
  await until(page, () => window.__cafe.player.mode === 'seated');
  await page.keyboard.press('q'); check('Q opens the menu', await seen(page.getByRole('dialog', { name: 'Menu' })));
  check('opening it frees the mouse', await until(page, () => !document.pointerLockElement));
  await page.getByText('Flat white').click(); await page.getByText('Cherry tart').click(); await page.getByText('Cardamom latte').click();
  check('one drink at a time', !(await page.getByLabel('Flat white').isChecked()) && (await page.getByLabel('Cherry tart').isChecked()));
  await page.getByRole('dialog').getByRole('button', { name: 'Call Ava over' }).click();
  check('Ava walks over and asks', await until(page, () => window.__cafe.store.getState().service === 'asking', null, 25000));
  check('your choices are still marked', await page.getByLabel('Cardamom latte').isChecked());
  await page.getByRole('button', { name: 'Order this' }).click();
  check('Ava repeats the order', await seen(page.getByText('A cardamom latte and a cherry tart. Coming right up.')));
  check('Josh goes to the machine', await until(page, () => window.__cafe.barista.manner === 'work', null, 40000));
  check('Ava carries it on a tray', await until(page, () => window.__cafe.server.carrying && window.__cafe.table.getState().items.every((i) => i.where === 'tray'), null, 40000));
  // walk a turn round the draughts board while waiting
  await page.keyboard.press('g'); await page.getByRole('button', { name: /Draughts/ }).click(); await page.waitForTimeout(300); await still(page);
  const square = (s) => page.evaluate((s) => { const w = window.__cafe, p = w.places.get(w.store.getState().seatId), q = 0.29 / 8, x = ((s % 8) - 3.5) * q, z = ((s >> 3) - 3.5) * q, t = p.rot + Math.PI; const v = w.three.camera.position.clone().set(p.x + Math.cos(t) * x + Math.sin(t) * z, p.y + 0.014, p.z - Math.sin(t) * x + Math.cos(t) * z).project(w.three.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }, s);
  // on a fresh board, where every front piece may move; later a capture could be compulsory
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key);
  check('it can be played from the keyboard', await page.evaluate(() => window.__cafe.games.getState().picked === 44));
  await page.mouse.click(...(await square(42))); check('clicking a piece picks it up', await until(page, () => window.__cafe.games.getState().picked === 42));
  await page.mouse.click(...(await square(35))); check('clicking a square moves it there', await until(page, () => !!window.__cafe.games.getState().board[35]));
  check('the house replies', await until(page, () => window.__cafe.games.getState().turn === 'you' && window.__cafe.games.getState().last.from < 24));
  await page.keyboard.press('Escape'); a = await state(page); check('Escape puts it away and keeps your seat', a.activity === null && a.mode === 'seated');
  check('the order reaches your table', await until(page, () => window.__cafe.table.getState().items.filter((i) => i.where === 'table').length === 2, null, 30000));
  const left = () => page.evaluate(() => window.__cafe.table.getState().items.map((i) => i.left));
  const [l0, f0] = await left(); await page.keyboard.press('1'); await page.waitForTimeout(2300); await page.getByRole('button', { name: 'Have a bite' }).click(); await page.waitForTimeout(2300);
  const [l1, f1] = await left(); check('a sip and a bite go down', l1 === l0 - 1 && f1 === f0 - 1, `${l0} to ${l1}, ${f0} to ${f1}`);

  await page.keyboard.press('g'); await page.getByRole('button', { name: /Pairs/ }).click(); await page.waitForTimeout(300); await still(page);
  const pair = await page.evaluate(() => { const c = window.__cafe.games.getState().deal.cards; return [0, c.lastIndexOf(c[0])]; });
  const card = (i) => square(((i >> 2) * 2) * 8 + (i % 4) * 2 + 9 - 0).then(async ([x, y]) => { const [x2, y2] = await square(((i >> 2) * 2) * 8 + (i % 4) * 2); return [(x + x2) / 2, (y + y2) / 2]; });
  for (const i of pair) { await page.mouse.click(...(await card(i))); await page.waitForTimeout(300); }
  check('turning two matching cards keeps them', await page.evaluate(([a, b]) => { const d = window.__cafe.games.getState().deal; return d.found[a] && d.found[b] && d.turns === 1; }, pair));
  await page.getByRole('button', { name: 'Put it away' }).click();

  await page.keyboard.press('n'); await page.waitForTimeout(300); await page.keyboard.type('Rain on the glass\nBuy pears'); await page.getByRole('button', { name: 'Close the notebook' }).click();
  await page.keyboard.press('e'); check('standing up works', await until(page, () => window.__cafe.player.mode === 'walking'));
  check('Ava goes back to reception', await until(page, () => Math.hypot(window.__cafe.server.x + 5, window.__cafe.server.z - 3.1) < 0.2, null, 25000));

  // change of heart: call, then walk away
  await spot(-2.9, 2.75, 2.8); await until(page, () => window.__cafe.store.getState().near === 'small-0-w:0'); await page.keyboard.press('e'); await until(page, () => window.__cafe.player.mode === 'seated');
  await page.getByRole('button', { name: 'Call Ava over' }).click(); await page.keyboard.press('e');
  check('calling and then leaving does not strand Ava', await until(page, () => window.__cafe.store.getState().service === 'free' && Math.hypot(window.__cafe.server.x + 5, window.__cafe.server.z - 3.1) < 0.2, null, 40000));

  // the bar belongs to Josh
  await spot(-4.75, -3.05, -Math.PI / 2); await until(page, () => window.__cafe.store.getState().near?.startsWith('stool-1')); await page.keyboard.press('e'); await until(page, () => window.__cafe.player.mode === 'seated');
  await page.getByRole('button', { name: 'Call Josh over' }).click();
  check('at the bar, Josh takes the order', await until(page, () => { const s = window.__cafe.store.getState(); return s.service === 'asking' && s.waiter === 'barista'; }, null, 25000));
  await page.getByText('Flat white').click(); await page.getByRole('button', { name: 'Order this' }).click();
  check('Josh makes it and carries it over', await until(page, () => window.__cafe.barista.carrying, null, 60000));
  check('Ava stays at reception meanwhile', await page.evaluate(() => Math.hypot(window.__cafe.server.x + 5, window.__cafe.server.z - 3.1) < 0.2));
  check('it lands on the bar in front of you', await until(page, () => window.__cafe.table.getState().items.some((i) => i.where === 'table' && i.dish === 'flat' && i.seatId.startsWith('stool-1')), null, 40000));

  // and either of them will talk
  await until(page, () => window.__cafe.store.getState().close === 'barista', null, 20000); await page.keyboard.press('t');
  const chat = page.getByRole('dialog', { name: 'Talking to Josh' }), log = chat.getByRole('log');
  check('T starts a conversation with Josh', await seen(chat) && (await log.locator('li').count()) === 1);
  await page.waitForTimeout(300); await page.keyboard.type('hmm, my name is Mim'); await page.keyboard.press('Enter'); check('Josh takes in your name', await seen(log.getByText(/^Josh Mim\./)));
  check('typing an m leaves the sound alone', !(await state(page)).sound);
  await chat.getByRole('button', { name: 'What do you recommend?' }).click(); check('a suggested question gets its answer', await seen(log.getByText(/no nonsense/)));
  await page.keyboard.press('Escape'); a = await state(page); check('leaving the chat keeps your seat', !a.panel && a.mode === 'seated');
  await until(page, () => window.__cafe.store.getState().close === 'barista'); await page.getByRole('button', { name: 'Talk to Josh' }).click(); await chat.getByRole('textbox').fill('Can I have a cherry tart please'); await page.keyboard.press('Enter');
  check('you can order by saying so', await until(page, () => window.__cafe.table.getState().items.some((i) => i.where === 'table' && i.dish === 'tart'), null, 60000));
  await page.keyboard.press('e'); await until(page, () => window.__cafe.player.mode === 'walking'); await spot(-3.6, 3.1, -Math.PI / 2);
  await until(page, () => window.__cafe.store.getState().close === 'server'); await page.keyboard.press('t');
  check('Ava talks at reception, and knows your name too', await seen(page.getByRole('dialog', { name: 'Talking to Ava' }).getByText(/Mim/)));
  await page.keyboard.press('Escape');
  await page.reload(); await waitPhase(page, 'outside');
  const kept = await page.evaluate(() => ({ who: window.__cafe.store.getState().look.top, notes: JSON.parse(localStorage.getItem('eaveslight.notes'))[0].text }));
  check('your notes and your character are remembered', kept.who === 6 && kept.notes === 'Rain on the glass\nBuy pears', JSON.stringify(kept));
  finish(c);
}

async function seats() {
  const c = await openCafe({ width: 960, height: 540, port: 5202, query: '&quality=low' }), { page } = c;
  await waitPhase(page, 'outside'); await page.evaluate(() => { const s = window.__cafe.store; s.setState({ firstPerson: false }); s.getState().setPhase('inside'); });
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
  await page.getByRole('button', { name: 'See yourself in the room' }).tap(); await page.waitForTimeout(1000); check('a tap changes the view', !(await state(page)).eyes); b = await state(page);
  await touch('touchStart', [{ x: 150, y: 300, id: 1 }, { x: 250, y: 300, id: 2 }]); await touch('touchMove', [{ x: 110, y: 300, id: 1 }, { x: 290, y: 300, id: 2 }]); await touch('touchEnd', []); await page.waitForTimeout(200);
  a = await state(page); check('pinching zooms', a.dist < b.dist - 0.3);
  await place(page, 0, -3.4, 0, -4); await until(page, () => window.__cafe.store.getState().near?.startsWith('window-chair'));
  await page.getByRole('button', { name: 'Sit facing the canal' }).tap();
  check('tapping sits down', await until(page, () => window.__cafe.player.mode === 'seated'));
  await page.screenshot({ path: '.shots/m_seated.png' });
  await page.getByRole('button', { name: 'Look out at the rain' }).tap(); await page.waitForTimeout(1500); check('tapping looks outside', (await state(page)).gazing);
  await page.getByRole('button', { name: 'Stand up' }).tap(); check('tapping stands up', await until(page, () => window.__cafe.player.mode === 'walking'));
  const fits = () => page.evaluate(() => [...document.querySelectorAll('button, dialog')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }));
  for (const p of ['reception', 'books', 'sound', 'help', 'menu', 'notes', 'games', 'talk']) { await page.evaluate((p) => window.__cafe.store.getState().openPanel(p), p); await page.waitForTimeout(350); check(`${p} panel fits the screen`, await fits()); await page.screenshot({ path: `.shots/m_${p}.png` }); await page.evaluate(() => window.__cafe.store.getState().openPanel(null)); }
  finish(c);
}

let open = [];
function finish(c) { const errors = [...new Set(c.errors)].filter((e) => /^error|^Error|^\w*Error/.test(e)); check('no errors in the console', errors.length === 0, errors.join(' | ').slice(0, 400)); open.push(c); }

import { mkdirSync } from 'node:fs';
mkdirSync('.shots', { recursive: true });
const runs = { desktop, visit, seats, mobile };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(runs)) {
  console.log(`\n${name}`);
  try { await runs[name](); } catch (e) { failed++; console.log('FAIL ', e.message.slice(0, 600)); }
  for (const c of open) await c.close(); open = [];
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
