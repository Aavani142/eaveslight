// Behind the scenes of Milestone 2: how a visitor is put together, and a filmed visit seen from both sides.
// node scripts/behind-company.mjs [people|film]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { openHouse, until, visitor } from './company.mjs';

const dir = 'docs/milestone-2/behind-the-scenes', tall = `${dir}/instagram-4x5`, film = 'docs/milestone-2/recording', tmp = '.shots/bts';
rmSync(tmp, { recursive: true, force: true }); for (const d of [dir, tall, film, tmp]) mkdirSync(d, { recursive: true });
const plain = { glasses: '', hat: '', neck: '' }, only = process.argv[2];
const join = (files, tile, size, out) => { execFileSync('magick', ['montage', ...files, '-tile', tile, '-geometry', '+6+6', '-background', '#1b1512', `${tmp}/m.png`]); execFileSync('magick', [`${tmp}/m.png`, '-resize', size, '-background', '#1b1512', '-gravity', 'center', '-extent', size, out]); console.log(out); };

if (!only || only === 'people') {
  const h = await openHouse({ port: 5331 });
  try {
    const a = await visitor(h, 'Mira', { width: 480, height: 1080, quality: 'high' });
    await a.page.getByRole('button', { name: 'Look around alone first' }).click(); await a.page.waitForFunction(() => window.__cafe.store.getState().phase === 'inside', null, { timeout: 40000 });
    await a.page.keyboard.press('v'); await a.page.waitForTimeout(1500); await a.page.addStyleTag({ content: '.hud { display: none }' });
    const dress = (l) => a.page.evaluate((l) => { const c = window.__cafe, p = c.player; Object.assign(p, { x: 0, z: 2.75, heading: 0.5 }); c.store.getState().setLook(l); }, l);
    const camera = (pos, look, fov) => a.page.evaluate((o) => { window.__cafe.view.override = o; }, { pos, look, fov });
    const shot = async (n) => { await a.page.waitForTimeout(1300); await a.page.screenshot({ path: `${tmp}/${n}.png` }); return `${tmp}/${n}.png`; };
    await dress({ ...plain, body: 'f', head: 'waves', fit: 'cardigan', skin: 3, hair: 4, top: 6, bottom: 9 }); await a.page.waitForTimeout(1500); await camera([0.9, 1.1, 5.4], [0, 0.93, 2.75], 38);
    // pull the live figure apart
    await a.page.evaluate(() => {
      const c = window.__cafe, person = c.cast.getState().visitor, meshes = []; person.root.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
      let Basic; c.three.scene.traverse((o) => { if (o.name === 'depth') Basic = o.material.constructor; });
      const kept = meshes.map((m) => m.material), painted = kept.map((m) => (m.userData.mask ? new Basic({ map: m.userData.mask, side: 2 }) : Object.assign(new Basic({ map: m.map, color: '#00ff00', side: 2 }), { alphaTest: 0.42 })));
      const undyed = (on) => { person.dress({ ...c.store.getState().look }); if (!on) return; };
      window.__parts = (what) => { undyed(false); meshes.forEach((m, i) => { m.material = what === 'mask' ? painted[i] : kept[i]; const body = kept[i].name === 'body'; m.visible = what === 'outfit' ? body : what === 'head' ? !body : true; }); };
    });
    const parts = []; for (const p of ['outfit', 'head', 'mask', 'all']) { await a.page.evaluate((p) => window.__parts(p), p); parts.push(await shot(`part-${p}`)); }
    join(parts, '4x1', '1920x1080', `${dir}/01-how-a-visitor-is-put-together.png`); join(parts, '2x2', '1080x1350', `${tall}/01-how-a-visitor-is-put-together.png`);
    // the same few parts, worn differently
    await a.page.setViewportSize({ width: 480, height: 540 }); const faces = [];
    const looks = [['f', 'fringe', 'jacket', 6, 3, 2, 2, {}], ['m', 'afro', 'denim', 3, 0, 0, 0, { glasses: 'square' }], ['f', 'bob', 'tee', 0, 4, 9, 3, { glasses: 'round' }], ['m', 'crop', 'parka', 4, 1, 7, 3, { hat: 'headphones' }], ['f', 'bun', 'dress', 5, 7, 5, 0, {}], ['m', 'coils', 'shirt', 7, 0, 6, 1, {}], ['f', 'sleek', 'hoodie', 2, 8, 11, 3, {}], ['m', 'swept', 'jumper', 1, 6, 4, 9, {}]];
    for (const [i, [body, head, fit, skin, hair, top, bottom, more]] of looks.entries()) { await dress({ ...plain, body, head, fit, skin, hair, top, bottom, ...more }); const y = body === 'f' ? 1.44 : 1.55; await camera([0.75, y + 0.08, 4.25], [0, y, 2.75], 32); await a.page.waitForTimeout(700); faces.push(await shot(`face-${i}`)); }
    join(faces, '4x2', '1920x1080', `${dir}/02-the-same-wardrobe-on-eight-people.png`); join(faces, '2x4', '1080x1350', `${tall}/02-the-same-wardrobe-on-eight-people.png`);
  } finally { await h.close(); }
}

if (!only || only === 'film') {
  const h = await openHouse({ port: 5332 }), size = { width: 960, height: 720, quality: 'balanced' };
  let cut = [];
  try {
    const start = (v) => { v.t0 = Date.now(); return v; };
    const ta = Date.now(), a = start(await visitor(h, 'Mira', { ...size, video: `${tmp}/a`, look: { ...plain, body: 'f', head: 'waves', fit: 'cardigan', skin: 1, hair: 2, top: 8, bottom: 3 } })); await a.signUp(); await a.enter();
    const tb = Date.now(), b = start(await visitor(h, 'Oren', { ...size, video: `${tmp}/b`, look: { ...plain, body: 'm', head: 'coils', fit: 'blazer', skin: 6, hair: 0, top: 9, bottom: 1, glasses: 'round' } })); await b.signUp(); await b.enter();
    await a.page.keyboard.press('v'); await b.page.keyboard.press('v'); await a.page.waitForTimeout(1500);
    // the moment both films are cut to: how far into each recording we are
    cut = [Date.now() - ta, Date.now() - tb]; const t = Date.now();
    await a.walk(-1.5, 1.7); await b.walk(0.5, 1.2); await b.face((await a.me()).x, (await a.me()).z); await b.page.keyboard.press('b'); await b.page.getByRole('button', { name: 'Wave' }).click(); await b.page.waitForTimeout(2600);
    await a.sit('small-0-w:0'); await b.sit('small-0-e:0'); await b.page.waitForTimeout(500);
    await a.page.evaluate(() => { const c = window.__cafe, id = [...c.tracks.keys()][0]; void c.ask('ask', { to: id }); }); await until(b.page, () => window.__cafe.net.getState().asks.length); await b.page.waitForTimeout(900); await b.page.keyboard.press('y'); await until(a.page, () => window.__cafe.net.getState().talk);
    for (const [v, text] of [[a, 'Hello! Come in out of the rain.'], [b, 'Thank you. Is the tart any good?'], [a, 'The best on this canal. ☕']]) { await v.page.getByLabel('Say something').fill(text); await v.page.keyboard.press('Enter'); await v.page.waitForTimeout(1900); }
    await a.page.keyboard.press('Escape'); await b.page.keyboard.press('Escape'); await b.page.keyboard.press('e'); await b.page.waitForTimeout(1600); await b.page.getByRole('button', { name: 'Step outside' }).click(); await a.page.waitForTimeout(2500);
    cut.push((Date.now() - t) / 1000); await a.context.close(); await b.context.close();
  } finally { await h.close(); }
  const [va, vb] = ['a', 'b'].map((d) => `${tmp}/${d}/${readdirSync(`${tmp}/${d}`)[0]}`), s = (ms) => (ms / 1000).toFixed(2);
  const make = (stack, out) => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', s(cut[0]), '-i', va, '-ss', s(cut[1]), '-i', vb, '-t', String(cut[2]), '-filter_complex', `[0:v]pad=iw+${stack === 'hstack' ? '6:ih' : '0:ih+6'}:0:0:0x1b1512,fps=25[a];[1:v]null,fps=25[b];[a]${stack === 'hstack' ? '[b]hstack' : '[b]vstack'},pad=ceil(iw/2)*2:ceil(ih/2)*2[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]); console.log(out); };
  make('hstack', `${film}/two-people-one-cafe.mp4`); make('vstack', `${film}/two-people-one-cafe-tall.mp4`);
}
process.exit(0);
