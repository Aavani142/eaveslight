import * as THREE from 'three';
import { paint } from '../config/brand';
import { dishById } from '../config/menu';
import { Batch } from './build/Batch';
import { toGroup } from './MaterialsContext';
import type { MaterialLibrary } from './materials/library';

const TAU = Math.PI * 2;
/** Slice `i` of `n`, as a wedge of a flat round. */
const wedge = (r: number, r2: number, h: number, i: number, n: number) => new THREE.CylinderGeometry(r, r2, h, 8, 1, false, (i / n) * TAU, TAU / n);

function bite(b: Batch, kind: string, i: number, n: number) {
  if (kind === 'croissant') {
    const k = i - (n - 1) / 2, a = k * 0.5;
    b.ball('paper', i % 2 ? '#b8722f' : '#cc8a42', 0.036 - Math.abs(k) * 0.006, [Math.sin(a) * 0.062, 0.034 - Math.abs(k) * 0.004, 0.02 - Math.cos(a) * 0.04 + 0.02], { seg: 14, scale: [0.72, 0.85, 1], rot: [0, -a, 0] });
    b.torus('paper', '#a5622a', 0.029 - Math.abs(k) * 0.005, 0.004, [Math.sin(a + 0.2) * 0.062, 0.034 - Math.abs(k) * 0.004, 0.04 - Math.cos(a + 0.2) * 0.04], { rot: [0, Math.PI / 2 - a, 0], seg: 14 });
  } else if (kind === 'tart') {
    b.geo('paper', '#b9793c', wedge(0.062, 0.052, 0.026, i, n), [0, 0.022, 0]);
    b.geo('glaze', '#5f1420', wedge(0.054, 0.054, 0.006, i, n), [0, 0.035, 0]);
    for (const [r, q] of [[0.022, 0.5], [0.041, 0.25], [0.041, 0.75]]) { const a = ((i + q) / n) * TAU; b.ball('glaze', '#8c1f2e', 0.0115, [Math.sin(a) * r, 0.042, Math.cos(a) * r], { seg: 10 }); }
  } else if (kind === 'bun') {
    b.geo('paper', '#a9612c', wedge(0.052, 0.058, 0.042, i, n), [0, 0.03, 0]);
    b.geo('ceramic', '#f3e6cf', wedge(0.05, 0.052, 0.008, i, n), [0, 0.054, 0]);
    const a = ((i + 0.5) / n) * TAU; b.ball('ceramic', '#f3e6cf', 0.013, [Math.sin(a) * 0.05, 0.047, Math.cos(a) * 0.05], { seg: 8, scale: [1, 1.5, 1] });
  } else if (kind === 'loaf') {
    b.box('paper', '#5d2f17', [0.024, 0.026, 0.085], [-0.038 + i * 0.0255, 0.022, 0], { bevel: 0.004 });
    if (i === 1) b.box('ceramic', '#f6e3a8', [0.022, 0.01, 0.026], [-0.012, 0.04, 0.005], { bevel: 0.003 });
  } else {
    const s = i % 2 ? 0.03 : -0.03, z = i < 2 ? -0.026 : i < 4 ? 0.026 : 0;
    if (i < 4) { b.box('paper', '#a8682f', [0.056, 0.018, 0.05], [s, 0.02, z], { bevel: 0.004 }); b.box('glaze', '#5a1a33', [0.046, 0.003, 0.04], [s, 0.03, z], { bevel: 0.001 }); }
    else { b.box('paper', '#b9793c', [0.1, 0.018, 0.09], [0.004, 0.039, 0.004], { bevel: 0.004, rot: [0, 0.4, 0] }); b.box('glaze', '#6b2140', [0.085, 0.003, 0.075], [0.004, 0.0495, 0.004], { bevel: 0.001, rot: [0, 0.4, 0] }); }
  }
}

export interface DishModel { group: THREE.Group; /** the part that is lifted; the saucer or plate stays */ lifted: THREE.Group; setLeft: (left: number) => void; steamAt: number }

/** Build a drink or plate that can be finished sip by sip. */
export function buildDish(id: string, mats: MaterialLibrary): DishModel {
  const d = dishById.get(id)!, group = new THREE.Group(), lifted = new THREE.Group();
  const make = (fn: (b: Batch) => void) => { const b = new Batch(id.length); fn(b); return toGroup(b, mats); };
  if ('plate' in d.look) {
    const kind = d.look.plate;
    group.add(make((b) => b.lathe('ceramic', paint.cream, [[0, 0.002], [0.05, 0.003], [0.078, 0.012], [0.08, 0.015], [0.05, 0.009], [0, 0.0085]], [0, 0, 0], { seg: 32 })));
    const parts = Array.from({ length: d.portions }, (_, i) => make((b) => bite(b, kind, i, d.portions)));
    parts.forEach((p) => group.add(p));
    // the last piece in the list is eaten first
    return { group, lifted, setLeft: (n) => parts.forEach((p, i) => { p.visible = i < n; }), steamAt: 0 };
  }
  const { vessel, liquid, foam } = d.look;
  const [r, h] = vessel === 'cup' ? [0.041, 0.056] : vessel === 'mug' ? [0.04, 0.086] : [0.034, 0.118];
  group.add(make((b) => {
    b.lathe('ceramic', vessel === 'glass' ? paint.walnut : paint.cream, [[0, 0.004], [0.045, 0.005], [0.072, 0.014], [0.074, 0.017], [0.045, 0.01], [0, 0.009]], [0, 0, 0], { seg: 32 });
    b.box('brass', paint.brass, [0.012, 0.003, 0.085], [0.056, 0.016, 0], { bevel: 0.001 });
  }));
  lifted.add(make((b) => {
    if (vessel === 'glass') {
      b.lathe('clearGlass', '#ffffff', [[0, 0.001], [r - 0.004, 0.001], [r, 0.01], [r + 0.003, h], [r + 0.001, h]], [0, 0, 0], { seg: 28 });
      b.torus('clearGlass', '#ffffff', 0.024, 0.0045, [r + 0.016, h * 0.5, 0], { seg: 18, scale: [0.8, 1.3, 1] });
    } else {
      const col = vessel === 'mug' ? '#8c9a6a' : paint.cream;
      b.lathe('ceramic', col, vessel === 'mug' ? [[0, 0.001], [r - 0.004, 0.001], [r, 0.008], [r, h], [r - 0.004, h], [r - 0.005, 0.008], [0, 0.006]] : [[0, 0.001], [0.018, 0.001], [0.03, 0.01], [0.039, 0.034], [r, h], [r - 0.003, h], [0.035, 0.034], [0.026, 0.012], [0, 0.007]], [0, 0, 0], { seg: 32 });
      b.torus('ceramic', col, vessel === 'mug' ? 0.022 : 0.015, 0.0042, [r + 0.008, h * 0.55, 0], { seg: 16 });
    }
  }));
  // drink: a body for clear glasses, and a surface that sinks as you drink
  const drink = make((b) => {
    if (vessel === 'glass') b.cyl('ceramic', liquid, [r - 0.001, r - 0.004, 1], [0, 0.5, 0], { seg: 24, vary: 0 });
  });
  const top = make((b) => {
    b.cyl('glaze', foam ?? liquid, [r - 0.0035, r - 0.0035, vessel === 'glass' && foam ? 0.014 : 0.002], [0, 0, 0], { seg: 24, vary: 0 });
    if (foam && vessel !== 'glass') for (const s of [0.012, 0.022]) b.torus('ceramic', liquid, s, 0.0018, [0, 0.0012, 0.002], { rot: [Math.PI / 2, 0, 0], seg: 20 });
  });
  lifted.add(drink, top); group.add(lifted); lifted.position.y = 0.01;
  return {
    group, lifted, steamAt: h,
    setLeft: (n) => {
      const full = Math.max(0, n / d.portions), y = 0.008 + (h - 0.018) * full, k = vessel === 'cup' ? 0.6 + 0.4 * full : 1;
      drink.visible = top.visible = n > 0; drink.position.y = 0.004; drink.scale.y = Math.max(0.001, y - 0.004); top.position.y = y; top.scale.set(k, 1, k);
    },
  };
}
