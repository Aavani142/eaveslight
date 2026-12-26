// Photographs the running café. Nothing is composited or retouched.
// node scripts/screenshots.mjs [wide|portrait]
import { mkdirSync } from 'node:fs';
import { openCafe, waitPhase } from './browser.mjs';

const sets = {
  wide: { width: 1920, height: 1080, dir: 'screenshots/milestone-1', port: 5231 },
  portrait: { width: 1080, height: 1350, dir: 'screenshots/milestone-1/instagram-4x5', port: 5232 },
};
const which = process.argv[2] ? [process.argv[2]] : Object.keys(sets);

for (const name of which) {
  const { width, height, dir, port } = sets[name], tall = name === 'portrait';
  mkdirSync(dir, { recursive: true });
  const c = await openCafe({ width, height, port, query: '&quality=high' }), { page } = c;
  const save = async (file) => { await page.screenshot({ path: `${dir}/${file}.png` }); console.log(`${dir}/${file}.png`); };
  // a tripod for the wide and detail views; the character shots use the game's own camera
  const tripod = async (v) => { await page.evaluate((o) => { window.__cafe.view.override = o; }, v); await page.waitForTimeout(900); };
  const place = (x, z, heading, yaw, pitch, dist) => page.evaluate(([x, z, h, y, p, d]) => { const w = window.__cafe; Object.assign(w.player, { x, z, heading: h }); Object.assign(w.view, { yaw: y, pitch: p, dist: d, goal: null, override: null }); }, [x, z, heading, yaw, pitch, dist]);

  await waitPhase(page, 'outside'); await page.waitForTimeout(1500);
  await save('00-the-lane-welcome-screen');
  await page.getByRole('button', { name: 'Enter the café' }).click();
  await waitPhase(page, 'inside'); await page.evaluate(() => window.__cafe.store.setState({ firstPerson: false })); await page.waitForTimeout(1200);

  await page.addStyleTag({ content: '.hud{visibility:hidden}' });
  await place(1.0, 3.6, 2.7, 2.7, 0.2, 3);
  await tripod(tall ? { pos: [-3.3, 2.5, 5.3], look: [1.0, 1.75, -3.2], fov: 66 } : { pos: [-3.7, 2.55, 5.5], look: [2.0, 1.35, -3.2], fov: 62 });
  await save('01-the-first-look');
  await place(3.6, 0.6, 0, 0, 0.2, 3);
  await tripod(tall ? { pos: [1.5, 1.75, -1.6], look: [-3.4, 1.35, -5.2], fov: 62 } : { pos: [1.9, 1.7, -1.9], look: [-4.2, 1.15, -4.7], fov: 52 });
  await save('02-inside-the-cafe');

  // character shots: real key presses, in-game camera, interface left on
  await page.addStyleTag({ content: '.hud{visibility:visible!important}' });
  await place(-3.5, 3.45, -2.0, -1.95, 0.2, 2.9); await page.waitForTimeout(1500);
  await save('03-first-character-interaction');
  await place(3.7, -1.6, 1.6, 1.95, 0.24, 3.3); await page.waitForTimeout(1200);
  await page.keyboard.down('w'); await page.waitForTimeout(1050);
  await save('04-movement-and-exploration');
  await page.keyboard.up('w');

  await page.addStyleTag({ content: '.hud{visibility:hidden!important}' });
  await tripod(tall ? { pos: [-0.35, 1.2, -3.95], look: [0.12, 0.98, -5.2], fov: 46 } : { pos: [-0.62, 1.12, -4.0], look: [0.22, 0.97, -5.1], fov: 42 });
  await save('05-details-that-feel-alive');
  const errors = c.errors.filter((e) => /^error|Error/.test(e));
  if (errors.length) console.log('console errors:', errors.slice(0, 3));
  await c.close();
}
process.exit(0);
