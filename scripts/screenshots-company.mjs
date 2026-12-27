// Photographs Milestone 2. Everyone in these pictures is a separate signed-in browser session on the real server.
// node scripts/screenshots-company.mjs [wide|portrait]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { openHouse, until, visitor } from './company.mjs';

const root = 'docs/milestone-2/screenshots';
const sets = { wide: { width: 1920, height: 1080, dir: root, port: 5321 }, portrait: { width: 1080, height: 1350, dir: `${root}/instagram-4x5`, port: 5322 } };
const plain = { glasses: '', hat: '', neck: '' };
const looks = {
  Mira: { ...plain, body: 'f', head: 'waves', fit: 'cardigan', skin: 1, hair: 2, top: 8, bottom: 3 },
  Oren: { ...plain, body: 'm', head: 'coils', fit: 'blazer', skin: 6, hair: 0, top: 9, bottom: 1, glasses: 'round' },
  Pia: { ...plain, body: 'f', head: 'bun', fit: 'dress', skin: 4, hair: 0, top: 6, bottom: 0 },
  Sol: { ...plain, body: 'm', head: 'curls', fit: 'jumper', skin: 2, hair: 3, top: 4, bottom: 3 },
};
const small = { width: 640, height: 400 };
const introduce = (v, p) => v.page.evaluate((p) => fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).then((r) => r.ok), p);

for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(sets)) {
  const { width, height, dir, port } = sets[name], wide = name === 'wide'; mkdirSync(dir, { recursive: true });
  const h = await openHouse({ port });
  const a = await visitor(h, 'Mira', { width, height, quality: 'high', look: looks.Mira });
  const save = async (file) => { await a.page.screenshot({ path: `${dir}/${file}.png` }); console.log(`${dir}/${file}.png`); };
  const tripod = (v) => a.page.evaluate((o) => { window.__cafe.view.override = o; }, v), wait = (ms) => a.page.waitForTimeout(ms);
  const quiet = () => until(a.page, () => !document.querySelector('.hud-foot .notice')?.textContent.match(/come in|left|asked/), null, 9000);
  try {
    await a.signUp(); await introduce(a, { status: 'Here until the rain stops', bio: 'I bind books, badly.', interests: ['maps', 'sourdough'] });
    await a.page.getByRole('button', { name: 'Change your look' }).click(); await a.page.getByRole('tab', { name: 'Clothes' }).click(); await wait(2500); await save('02-your-digital-identity'); await a.page.keyboard.press('Escape');
    await a.enter();
    const b = await visitor(h, 'Oren', { ...small, look: looks.Oren }); await b.signUp(); await introduce(b, { status: 'Happy to chat', bio: 'New in town. Ask me about bridges.', interests: ['bridges', 'old films', 'tea'] }); await b.enter();
    // one: meeting
    await b.walk(0.2, 0.85); await b.face((await a.me()).x, (await a.me()).z); await b.walk(0.2, 1.1); const p = await b.me(); await a.face(p.x, p.z, 0.08); await quiet();
    await b.page.keyboard.press('b'); await b.page.getByRole('button', { name: 'Wave' }).click();
    await until(a.page, () => { const c = window.__cafe, id = [...c.tracks.keys()][0], t = c.tracks.get(id), v = c.three.camera.position.clone(); let top = 0; c.three.scene.traverse((o) => { if (/^Bip01_[LR]_Hand$/.test(o.name)) { o.getWorldPosition(v); if (Math.hypot(v.x - t.x, v.z - t.z) < 0.8) top = Math.max(top, v.y); } }); return top > 1.38; }, null, 5000); await save('01-meet-someone-new');
    // three and four: a table together, and a conversation
    await a.sit('small-0-w:0'); await b.sit('small-0-e:0'); await a.page.evaluate(() => { const c = window.__cafe, t = [...c.tracks.values()][0]; Object.assign(c.view, { yaw: Math.atan2(t.x - c.player.x, t.z - c.player.z), pitch: 0.04, goal: null }); }); await wait(900);
    await a.page.keyboard.press('r'); await until(b.page, () => window.__cafe.net.getState().asks.length); await b.page.keyboard.press('y'); await until(a.page, () => window.__cafe.net.getState().talk);
    const line = async (v, t) => { await v.page.getByLabel('Say something').fill(t); await v.page.keyboard.press('Enter'); await wait(1700); };
    await line(a, 'Is this your first time here?'); await line(b, 'It is. I saw the lamps from the bridge.'); await line(a, 'Then you should try the cherry tart.'); await line(b, 'Sold. What are you reading? 📚'); await save('04-real-time-conversations');
    await a.page.keyboard.press('Escape'); await b.page.keyboard.press('Escape'); await a.page.keyboard.press('v'); await wait(1200); await until(a.page, () => Number(document.querySelector('.blink').style.opacity) === 0); await wait(400);
    await tripod(wide ? { pos: [-0.35, 1.5, 4.1], look: [-2.05, 0.95, 2.1], fov: 40 } : { pos: [-0.6, 1.55, 4.6], look: [-2.0, 1.05, 2.1], fov: 42 }); await wait(1600); await save('03-together-at-the-cafe'); await tripod(null);
    // five: more people
    const c = await visitor(h, 'Pia', { ...small, look: looks.Pia }); await c.signUp(); await c.enter(); await c.sit('stool-1:0').catch(() => 0); if ((await c.me()).seat === null) await c.sit(await c.page.evaluate(() => window.__cafe.world.seats.find((s) => s.zone === 'bar').id)); await c.page.evaluate(() => window.__cafe.three.setFrameloop('never'));
    const d = await visitor(h, 'Sol', { ...small, look: looks.Sol }); await d.signUp(); await d.enter(); await d.walk(-3.6, 0.9); await d.face(-7, 1.5);
    await c.page.keyboard.press('c'); await c.page.getByLabel('Say something to the room').fill('Josh says the kettle is on, if anyone wants tea'); await c.page.keyboard.press('Enter');
    await quiet(); await tripod(wide ? { pos: [0.9, 1.95, 4.75], look: [-3.5, 0.95, 0.2], fov: 54 } : { pos: [0.6, 2.0, 5.2], look: [-2.9, 1.05, 0.6], fov: 58 }); await wait(1800); await save('05-a-living-cafe'); await tripod(null);
    console.log('     people in that room:', await a.page.evaluate(() => [...Object.values(window.__cafe.net.getState().people)].map((q) => q.name).concat('Mira (this window)').join(', ')));
    await c.page.close(); await d.page.close();
    // six: two rooms at the same moment
    await b.context.close(); const e = await visitor(h, 'Oren', { width, height, quality: 'balanced' }); await e.page.getByRole('button', { name: 'Log in' }).click(); await e.page.getByLabel('Username').fill('oren'); await e.page.getByLabel('Password').fill('a good long password'); await e.page.getByRole('dialog').getByRole('button', { name: 'Log in' }).click(); await e.page.getByRole('dialog').waitFor({ state: 'detached' });
    await e.enter(); await e.page.getByRole('button', { name: /The front room/ }).click(); await e.page.getByLabel('Name for a new room').fill('Oren’s corner'); await e.page.getByRole('button', { name: 'Open a room' }).click(); await e.page.getByRole('button', { name: 'Go in' }).click(); await until(e.page, () => window.__cafe.net.getState().room?.name.includes('corner') && !window.__cafe.store.getState().panel);
    await e.page.evaluate(() => window.__cafe.store.getState().setTime('morning'));
    console.log('     light in Oren’s room:', await e.page.evaluate(() => window.__cafe.store.getState().time), 'in the front room:', await a.page.evaluate(() => window.__cafe.store.getState().time));
    for (const v of [a, e]) { await v.page.setViewportSize(wide ? { width: 960, height: 1080 } : { width: 1080, height: 675 }); if ((await v.me()).seat) await v.page.keyboard.press('e'); if (await v.page.evaluate(() => window.__cafe.store.getState().firstPerson)) await v.page.keyboard.press('v'); await v.page.waitForTimeout(1300); await v.walk(-0.3, 1.9); await v.face(-3, -3, 0.14); }
    await e.page.waitForTimeout(6000); for (const [v, t] of [[a, 'Quiet in here now.'], [e, 'A whole café to myself.']]) { await v.page.keyboard.press('c'); await v.page.getByLabel('Say something to the room').fill(t); await v.page.keyboard.press('Enter'); await v.page.waitForTimeout(500); await v.page.getByRole('button', { name: 'Close', exact: true }).click(); }
    await e.page.waitForTimeout(700); await a.page.screenshot({ path: `${dir}/six-a.png` }); await e.page.screenshot({ path: `${dir}/six-b.png` });
    console.log('     Mira sees', await a.page.evaluate(() => window.__cafe.tracks.size), 'others, Oren sees', await e.page.evaluate(() => window.__cafe.tracks.size));
    execFileSync('magick', [`${dir}/six-a.png`, `${dir}/six-b.png`, wide ? '+append' : '-append', `${dir}/06-different-spaces.png`]);
    for (const f of ['six-a', 'six-b']) rmSync(`${dir}/${f}.png`); console.log(`${dir}/06-different-spaces.png`);
    if (a.errors.length) console.log('console messages:', a.errors.slice(0, 3));
  } finally { await h.close(); }
}
process.exit(0);
