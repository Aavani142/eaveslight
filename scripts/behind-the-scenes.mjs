// Shows how the finished café is put together, by peeling layers off the live scene.
// These are made from the current build; they are not photographs of work in progress.
// node scripts/behind-the-scenes.mjs [part of a file name, to retake just that one]
import { mkdirSync } from 'node:fs';
import { openCafe, waitPhase } from './browser.mjs';

const root = 'screenshots/behind-the-scenes';
const sets = {
  wide: { width: 1920, height: 1080, dir: root, room: { pos: [1.9, 1.7, -1.9], look: [-4.2, 1.15, -4.7], fov: 52 }, above: { pos: [0, 15.5, 10.5], look: [0, 0, 0.5], fov: 42 }, people: { pos: [0, 1.4, 5.3], look: [0, 0.98, 2.6], fov: 40 } },
  portrait: { width: 1080, height: 1350, dir: `${root}/instagram-4x5`, room: { pos: [1.5, 1.75, -1.6], look: [-3.4, 1.35, -5.2], fov: 62 }, above: { pos: [0, 21, 13], look: [0, 0, 0.3], fov: 46 }, people: { pos: [0, 1.4, 5.3], look: [0, 0.98, 2.6], fov: 44 } },
};

/** Runs in the page. Each stage starts from the finished scene and is undone before the next. */
function installStages() {
  const { three, view } = window.__cafe, { scene, gl } = three;
  const meshes = []; const lights = [];
  scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) meshes.push(o); if (o.isLight) lights.push(o); });
  const Basic = meshes.find((m) => m.name === 'depth').material.constructor;
  const Standard = meshes.find((m) => m.name === 'wood').material.constructor;
  const air = meshes.find((m) => m.name === 'far').material.uniforms;
  const sun = lights.find((l) => l.isDirectionalLight), hemi = lights.find((l) => l.isHemisphereLight);
  const Color = sun.color.constructor;
  let undo = [];
  const set = (o, k, v) => { const was = o[k]; o[k] = v; undo.push(() => { o[k] = was; }); };
  // the app rewrites these every frame, so hold them at a value instead
  const hold = (o, k, v) => { const was = o[k]; Object.defineProperty(o, k, { configurable: true, get: () => v, set: () => {} }); undo.push(() => { delete o[k]; o[k] = was; }); };
  const solid = (m) => m.isMesh && m.name !== 'depth' && !Array.isArray(m.material) && !m.material.isShaderMaterial && !(m.material.transparent && m.name !== 'stained') || m.name === 'far';
  const bare = (paper) => {
    set(scene, 'background', new Color(paper)); set(scene, 'fog', null);
    for (const m of meshes) if (!solid(m)) set(m, 'visible', false);
  };
  window.__stage = {
    reset() { undo.reverse().forEach((f) => f()); undo = []; gl.shadowMap.needsUpdate = true; },
    wireframe() {
      bare('#0d1a24');
      const fill = new Basic({ color: '#0d1a24', side: 2, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 });
      const line = new Basic({ color: '#8fc4d6', wireframe: true }), far = new Basic({ color: '#2d4a5a', wireframe: true });
      for (const m of meshes.filter(solid)) {
        const over = m.clone(false); over.material = m.name === 'far' || m.name === 'farGlow' ? far : line;
        m.parent.add(over); undo.push(() => over.removeFromParent());
        set(m, 'material', fill);
      }
    },
    clay() {
      bare('#c9c6c0');
      const clay = new Standard({ color: '#b9b4ab', roughness: 0.95, side: 2 });
      for (const m of meshes.filter(solid)) set(m, 'material', clay);
      hold(air.uLampGlow, 'value', 0); hold(air.uFlame, 'value', 0);
      // the app tints its lights in place each frame, so these must refuse to change
      const fixed = (hex) => { const col = new Color(hex); col.copy = () => col; return col; };
      const white = fixed('#ffffff'), low = fixed('#a8a49c');
      for (const m of meshes) if (m.name === 'far' || m.name === 'farGlow') set(m, 'visible', false);
      hold(sun, 'color', white); hold(sun, 'intensity', 3);
      hold(hemi, 'color', white); hold(hemi, 'groundColor', low); hold(hemi, 'intensity', 2.6);
      set(scene, 'environmentIntensity', 0);
      for (const l of lights) if (l.isSpotLight) hold(l, 'intensity', 0);
    },
    lampsOff() {
      hold(air.uLampGlow, 'value', 0); hold(air.uFlame, 'value', 0);
      for (const l of lights) if (l.isSpotLight) hold(l, 'intensity', 0);
      for (const m of meshes) if (m.name === 'shade') hold(m.material, 'emissiveIntensity', 0);
      for (const m of meshes) if (m.name === 'bulb') { const c = new Color('#3a352c'); hold(m.material, 'color', c); }
      set(scene, 'environmentIntensity', 0.12);
    },
    roofOff() {
      const cut = sun.shadow.getFrustum().planes[0].clone(); cut.normal.set(0, -1, 0); cut.constant = 2.6;
      set(gl, 'clippingPlanes', [cut]); set(scene, 'fog', null);
      for (const m of meshes) if (m.isMesh && m.material.isShaderMaterial && m.name !== 'far') set(m, 'visible', false);
    },
  };
}

// one browser and one load for every size: two copies at full quality overwhelm a laptop
const which = Object.keys(sets), only = process.argv[2] ?? '';
const first = sets[which[0]];
const c = await openCafe({ width: first.width, height: first.height, port: 5241, query: '&quality=high' }), { page } = c;
await waitPhase(page, 'outside');
await page.getByRole('button', { name: 'Enter the café' }).click();
await waitPhase(page, 'inside'); await page.evaluate(() => window.__cafe.store.setState({ firstPerson: false })); await page.waitForTimeout(1500);
await page.addStyleTag({ content: '.hud{visibility:hidden!important}' });
await page.evaluate(() => Object.assign(window.__cafe.player, { x: 3.6, z: 0.6, heading: 0 }));
await page.evaluate(installStages);
for (const [file, stage, camera] of [
  ['01-wireframe', 'wireframe', 'room'], ['02-plain-shapes', 'clay', 'room'], ['03-colour-with-the-lamps-off', 'lampsOff', 'room'],
  ['04-finished', null, 'room'], ['05-roof-off', 'roofOff', 'above'],
  ['06-people-wireframe', 'wireframe', 'people'], ['07-people-plain', 'clay', 'people'], ['08-people-finished', null, 'people'],
].filter(([file]) => file.includes(only))) {
  // Ava, a visitor and Josh, lined up on the open floor
  if (camera === 'people') await page.evaluate(() => { const w = window.__cafe; Object.assign(w.player, { x: 0, z: 2.6, heading: 0 }); Object.assign(w.server, { x: -0.75, z: 2.6, heading: 0, face: 0 }); Object.assign(w.barista, { x: 0.75, z: 2.6, heading: 0, face: 0 }); });
  await page.evaluate((s) => { window.__stage.reset(); if (s) window.__stage[s](); }, stage);
  for (const name of which) {
    const { width, height, dir } = sets[name];
    mkdirSync(dir, { recursive: true });
    await page.setViewportSize({ width, height });
    await page.evaluate((v) => { window.__cafe.view.override = v; window.__cafe.three.gl.shadowMap.needsUpdate = true; }, sets[name][camera]);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${dir}/${file}.png` }); console.log(`${dir}/${file}.png`);
  }
}
if (c.errors.length) console.log('console messages:', c.errors.slice(0, 4));
await c.close();
process.exit(0);
