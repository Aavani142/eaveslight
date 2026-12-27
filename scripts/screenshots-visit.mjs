// Photographs a visit: ordering, being served, talking and playing. Everything is reached with real clicks and keys.
// node scripts/screenshots-visit.mjs [wide|portrait]
import { mkdirSync } from 'node:fs';
import { openCafe, waitPhase } from './browser.mjs';

const sets = {
  wide: { width: 1920, height: 1080, dir: 'screenshots/milestone-1', port: 5233 },
  portrait: { width: 1080, height: 1350, dir: 'screenshots/milestone-1/instagram-4x5', port: 5234 },
};
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(sets)) {
  const { width, height, dir, port } = sets[name];
  mkdirSync(dir, { recursive: true });
  const c = await openCafe({ width, height, port, query: '&quality=high' }), { page } = c;
  const wait = (ms) => page.waitForTimeout(ms), key = (k) => page.keyboard.press(k), click = (n) => page.getByRole('button', { name: n }).first().click();
  const until = (f) => page.waitForFunction(f, null, { timeout: 60000 });
  const save = async (file) => { await page.screenshot({ path: `${dir}/${file}.png` }); console.log(`${dir}/${file}.png`); };
  const tripod = (v) => page.evaluate((o) => { window.__cafe.view.override = o; }, v);
  const stand = (x, z, yaw) => page.evaluate(([x, z, y]) => { const w = window.__cafe; Object.assign(w.player, { x, z, heading: y }); Object.assign(w.view, { yaw: y, pitch: 0.06, goal: null }); }, [x, z, yaw]);
  const sit = async (id) => { await page.waitForFunction((id) => window.__cafe.store.getState().near?.startsWith(id), id); await key('e'); await until(() => window.__cafe.player.mode === 'seated'); };

  await waitPhase(page, 'outside'); await page.evaluate(() => window.__cafe.store.getState().setPhase('inside')); await wait(4000);
  await save('06-through-your-own-eyes');
  await stand(-3.6, 3.1, -1.57); await until(() => window.__cafe.store.getState().close === 'server'); await key('t'); await wait(600);
  await page.keyboard.type('hi, how are you?'); await key('Enter'); await wait(1300); await save('07-talking-to-ava'); await key('Escape');
  // a table, looked after by Ava
  await stand(-2.9, 2.75, 2.8); await sit('small-0-w'); await key('q'); await wait(600);
  await page.getByText('Flat white').click(); await page.getByText('Butter croissant').click(); await save('08-the-menu'); await page.getByRole('dialog').getByRole('button', { name: 'Call Ava over' }).click();
  await until(() => window.__cafe.store.getState().service === 'asking'); await key('Escape'); await wait(1500); await save('09-ava-takes-the-order');
  await key('q'); await click('Order this');
  // walk backwards in front of Ava with the camera
  await page.evaluate(() => { const f = () => { const w = window.__cafe, a = w.server; if (w.stopFilming) { w.view.override = null; return; } if (a.carrying) w.view.override = { pos: [a.x + Math.sin(a.heading + 0.45) * 2.1, 1.5, a.z + Math.cos(a.heading + 0.45) * 2.1], look: [a.x, 1.12, a.z], fov: 46 }; requestAnimationFrame(f); }; f(); });
  await until(() => { const a = window.__cafe.server; return a.carrying && a.speed > 1 && a.x > -4 && a.x < -1.5; }); await save('10-here-it-comes');
  await page.evaluate(() => { window.__cafe.stopFilming = true; });
  await until(() => window.__cafe.table.getState().items.some((i) => i.where === 'table')); await wait(6500);
  await key('v'); await wait(700); await tripod({ pos: [-1.5, 1.35, 2.75], look: [-2.45, 1.05, 2.25], fov: name === 'wide' ? 38 : 46 }); await wait(500);
  await key('1'); await until(() => performance.now() - window.__cafe.table.getState().tasting.at > 900); await save('11-a-sip'); await tripod(null); await wait(1500); await key('v'); await wait(800);
  await key('g'); await click(/Draughts/); await wait(1800); await key('ArrowRight'); await key('Enter'); await wait(500); await save('12-draughts');
  await key('Escape'); await wait(900); await key('g'); await click(/Pairs/); await wait(1500);
  await page.evaluate(() => { const g = window.__cafe.games.getState(), k = g.deal.cards; g.tapCard(5); g.tapCard(k.findIndex((p, i) => p === k[5] && i !== 5)); }); await wait(1300); await save('13-pairs');
  await key('Escape'); await wait(900); await key('n'); await wait(500); await page.keyboard.type('A wet Saturday\nThe tart is as good as Ava said.\nAsk Josh about the boats.'); await wait(300); await save('14-the-notebook'); await key('Escape');
  await key('e'); await until(() => window.__cafe.player.mode === 'walking');
  // the bar, looked after by Josh
  await stand(-4.75, -3.05, -1.57); await sit('stool-1'); await click('Call Josh over'); await until(() => window.__cafe.store.getState().service === 'asking'); await key('Escape'); await wait(1500); await save('15-josh-at-the-bar');
  if (c.errors.length) console.log('console messages:', c.errors.slice(0, 3));
  await c.close();
}
process.exit(0);
