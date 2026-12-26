import * as THREE from 'three';
import type { Batch, Vec3 } from './build/Batch';
import { paint } from '../config/brand';
import { doorway, room, southWindows } from './plan';
import { fern, trailing } from './furniture/plants';
import { wallLantern } from './furniture/details';

const wallTones = ['#8d7a66', '#a3856a', '#7d6a5c', '#94705c', '#6f6a5e', '#a08f76', '#85604f', '#77756a'];
const roofTones = ['#3f4247', '#4d3f3a', '#46433f', '#3a4146'];

/** One narrow canal house, facing +z, base at local origin. */
function house(b: Batch, w: number, h: number, i: number) {
  const d = 5, wall = wallTones[i % 8], roof = roofTones[i % 4], rh = w * 0.52;
  b.box('far', wall, [w, h, d], [0, h / 2, -d / 2], { bevel: 0 });
  const g = new THREE.Shape();
  if (i % 3 === 1) { // stepped gable
    const n = 5;
    g.moveTo(-w / 2, 0);
    for (let k = 0; k < n; k++) { g.lineTo(-w / 2 + (k * w) / 2 / n, ((k + 1) * rh * 1.1) / n); g.lineTo(-w / 2 + ((k + 1) * w) / 2 / n - 0.02, ((k + 1) * rh * 1.1) / n); }
    for (let k = n - 1; k >= 0; k--) { g.lineTo(w / 2 - ((k + 1) * w) / 2 / n + 0.02, ((k + 1) * rh * 1.1) / n); g.lineTo(w / 2 - (k * w) / 2 / n, ((k + 1) * rh * 1.1) / n); }
    g.lineTo(w / 2, 0);
  } else { g.moveTo(-w / 2, 0); g.lineTo(0, rh); g.lineTo(w / 2, 0); }
  b.geo('far', wall, new THREE.ExtrudeGeometry(g, { depth: 0.3, bevelEnabled: false }), [0, h, -0.3], { vary: 0 });
  const sl = Math.hypot(w / 2, rh), an = Math.atan2(rh, w / 2);
  for (const s of [-1, 1]) b.box('far', roof, [sl + 0.2, 0.12, d + 0.15], [(s * w) / 4, h + rh / 2 + 0.03, -d / 2 - 0.05], { rot: [0, 0, -s * an], bevel: 0 });
  b.box('far', '#5d4a40', [0.5, 1.3, 0.5], [w * 0.27, h + rh * 0.8, -d * 0.5], { bevel: 0 });
  const cols = Math.max(2, Math.floor(w / 1.35)), floors = Math.floor(h / 2.3);
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * (w / cols), y = 1.35 + f * 2.25, ww = 0.62, wh = f ? 1.15 : 1.35;
    b.box('far', '#d3c6ae', [ww + 0.16, wh + 0.16, 0.08], [x, y, 0.02], { bevel: 0 });
    const lit = b.rnd();
    if (lit > 0.45) b.box('farGlow', lit > 0.8 ? '#ffc572' : lit > 0.62 ? '#f0a04e' : '#c97f42', [ww, wh, 0.02], [x, y, 0.065], { bevel: 0, vary: 0.25 });
    else b.box('far', '#2f3a42', [ww, wh, 0.02], [x, y, 0.065], { bevel: 0 });
    b.box('far', '#cdbfa6', [0.05, wh, 0.02], [x, y, 0.085], { bevel: 0 });
    b.box('far', '#cdbfa6', [ww, 0.05, 0.02], [x, y + 0.12, 0.085], { bevel: 0 });
  }
  if (i % 4 === 2) { b.box('farGlow', '#ffc87f', [w * 0.6, 0.12, 0.05], [0, 2.35, 0.1], { bevel: 0 }); b.box('far', '#74303a', [w * 0.8, 0.06, 0.9], [0, 2.55, 0.45], { rot: [0.35, 0, 0], bevel: 0 }); }
}

function streetLamp(b: Batch, pos: Vec3) {
  b.at(pos, 0, () => {
    b.cyl('iron', '#20262a', [0.035, 0.06, 2.9], [0, 1.45, 0], { seg: 10 });
    b.lathe('iron', '#20262a', [[0.14, 0], [0.13, 0.2], [0.07, 0.35], [0.05, 0.5]], [0, 0, 0], { seg: 12 });
    b.box('iron', '#20262a', [0.44, 0.025, 0.025], [0, 2.62, 0], { bevel: 0 });
    b.cyl('farGlow', '#ffc777', [0.12, 0.075, 0.27], [0, 3.05, 0], { seg: 6, vary: 0 });
    b.cyl('iron', '#20262a', [0.03, 0.17, 0.14], [0, 3.26, 0], { seg: 6 });
  });
}

function tree(b: Batch, pos: Vec3, h: number, color: string) {
  b.at(pos, b.rnd() * 6, () => {
    b.tube('far', '#4a3c30', [[0, 0, 0], [0.08, h * 0.3, 0.05], [-0.05, h * 0.62, 0]], 0.13, { steps: 6 });
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, r = 0.9 + b.rnd() * 0.6, y = h * (0.62 + b.rnd() * 0.36);
      const tip: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r];
      b.tube('far', '#4a3c30', [[0, h * 0.45, 0], [tip[0] * 0.5, (y + h * 0.5) / 2 + 0.2, tip[2] * 0.5], tip], 0.035, { steps: 4, seg: 4 });
      for (let k = 0; k < 70; k++) {
        const u = b.rnd() * 6.28, q = Math.pow(b.rnd(), 0.5) * 0.85, v = (b.rnd() - 0.5) * 1.1;
        b.geo('far', color, new THREE.PlaneGeometry(0.17, 0.11), [tip[0] + Math.cos(u) * q, tip[1] + v, tip[2] + Math.sin(u) * q], { rot: [b.rnd() * 3, b.rnd() * 3, b.rnd() * 3], vary: 0.4 });
      }
    }
  });
}

/** Terrace of houses along local x. */
function terrace(b: Batch, x0: number, x1: number, seedOffset: number, minH = 5.2) {
  let x = x0, i = seedOffset;
  while (x < x1) {
    const w = 3 + b.rnd() * 1.9, h = minH + b.rnd() * 3.6;
    b.at([x + w / 2, 0, b.rnd() * 0.35], 0, () => house(b, w, h, i));
    x += w + 0.05; i += 1 + Math.floor(b.rnd() * 3);
  }
}

/** Far bank only: this batch is mirrored below the water to make reflections. */
export function buildFarBank(b: Batch) {
  b.at([0, 0, -20], 0, () => {
    terrace(b, -32, 32, 0);
    b.box('far', '#6d675e', [70, 1.1, 2.6], [0, -0.5, 1.5], { bevel: 0 });
    for (let i = 0; i < 9; i++) streetLamp(b, [-26 + i * 6.4, 0.05, 2.3]);
    tree(b, [-12.2, 0, 1.8], 4.6, '#7a7a3e'); tree(b, [-1.6, 0, 1.9], 4, '#a0683a'); tree(b, [7.6, 0, 1.8], 4.8, '#6f7440'); tree(b, [17.5, 0, 1.8], 4.3, '#96653a');
  });
}

/** Canal side: quay, railing, a moored boat. */
export function buildQuay(b: Batch) {
  b.box('cobble', '#8d857a', [70, 0.3, 3.4], [0, -0.17, -7.95], { bevel: 0 });
  b.box('stone', '#7a7268', [70, 1.2, 0.3], [0, -0.55, -9.7], { bevel: 0.02 });
  for (let i = 0; i < 24; i++) b.cyl('iron', '#20262a', [0.022, 0.022, 0.95], [-17 + i * 1.5, 0.45, -9.55], { seg: 6 });
  for (const y of [0.55, 0.92]) b.cyl('iron', '#20262a', [0.014, 0.014, 36], [0, y, -9.55], { rot: [0, 0, Math.PI / 2], seg: 6 });
  streetLamp(b, [-1.65, 0, -9.1]); streetLamp(b, [8.4, 0, -9.1]); streetLamp(b, [-9.4, 0, -9.1]);
  b.at([4.4, -0.75, -11.4], 0.06, () => {
    const hull = new THREE.Shape(); hull.moveTo(-2.2, 0); hull.quadraticCurveTo(0, -0.95, 2.3, 0); hull.quadraticCurveTo(0, 0.95, -2.2, 0);
    b.geo('far', '#5a2f2c', new THREE.ExtrudeGeometry(hull, { depth: 0.5, bevelEnabled: false }), [0, 0.35, 0], { rot: [Math.PI / 2, 0, 0], vary: 0 });
    b.box('far', '#a58a62', [1.6, 0.5, 0.62], [-0.1, 0.58, 0], { bevel: 0.05 });
    for (let i = 0; i < 3; i++) b.box('farGlow', '#f0a04e', [0.28, 0.2, 0.64], [-0.6 + i * 0.5, 0.62, 0], { bevel: 0, vary: 0 });
  });
}

/** Street side: the lane, its houses, and the café front. */
export function buildLane(b: Batch) {
  b.box('cobble', '#7f776d', [70, 0.3, 16], [0, -0.2, 14.3], { bevel: 0, grain: 0 });
  b.box('stone', '#8a8277', [19.5, 0.12, 1.15], [0, -0.03, 6.9], { bevel: 0.02 });
  b.at([0, -0.05, 22.5], Math.PI, () => terrace(b, -30, 30, 3));
  for (const s of [-1, 1]) b.at([s * 12.5, -0.05, 6.3], 0, () => { house(b, 5.6, s > 0 ? 6.6 : 7.4, s > 0 ? 5 : 1); b.at([s * 5.4, 0, 0], 0, () => house(b, 5, 6.1, s > 0 ? 8 : 6)); });
  streetLamp(b, [-6.3, -0.05, 9.2]); streetLamp(b, [7.6, -0.05, 9.2]);

  // facade
  b.box('stone', '#7d7469', [7.95, 0.45, 0.08], [-4.98, 0.22, room.z1 + 0.38], { bevel: 0.02 });
  b.box('stone', '#7d7469', [7.95, 0.45, 0.08], [4.98, 0.22, room.z1 + 0.38], { bevel: 0.02 });
  for (const x of [-8.95, -4.95, -1.65, 1.65, 4.95, 8.95]) b.box('wood', paint.timber, [0.2, 3.7, 0.12], [x, 1.85, room.z1 + 0.38], { grain: 1 });
  b.box('stone', '#8f867a', [1.7, 0.09, 0.62], [0, 0.0, room.z1 + 0.62], { bevel: 0.02 });
  for (const s of [-1, 1]) wallLantern(b, [s * 1.12, 2.02, room.z1 + 0.36], 0);
  // planters under the windows
  for (const o of southWindows) b.at([o.x, 0, room.z1 + 0.62], 0, () => {
    b.box('wood', paint.oliveDeep, [1.9, 0.4, 0.36], [0, 0.24, 0], { bevel: 0.012 });
    b.box('wood', paint.walnut, [1.96, 0.04, 0.42], [0, 0.45, 0]);
    for (let i = 0; i < 5; i++) b.at([-0.74 + i * 0.37, 0.44, 0.02], i, () => { fern(b, 0.32, 10); if (i % 2) trailing(b, 5, 0.32, 0.2); });
    for (let i = 0; i < 20; i++) b.ball('paper', ['#c4715a', '#e6cfa6', '#8a3341'][i % 3], 0.026, [-0.85 + b.rnd() * 1.7, 0.6 + b.rnd() * 0.16, -0.06 + b.rnd() * 0.2], { seg: 6 });
  });
  // bicycle against the wall
  b.at([-1.95, 0.05, room.z1 + 0.95], 0.06, () => {
    const c = '#3d524d';
    for (const x of [-0.5, 0.52]) {
      b.torus('iron', '#1b1b1b', 0.33, 0.016, [x, 0.34, 0], { seg: 32 });
      for (let i = 0; i < 9; i++) b.cyl('iron', '#8d8d88', [0.0018, 0.0018, 0.64], [x, 0.34, 0], { rot: [0, 0, (i * Math.PI) / 9], seg: 3 });
    }
    const tube = (p: Vec3, q: Vec3, r = 0.014) => b.tube('ceramic', c, [p, q], r, { steps: 1, seg: 8 });
    tube([-0.5, 0.34, 0], [-0.22, 0.82, 0]); tube([-0.5, 0.34, 0], [-0.06, 0.32, 0]); tube([-0.06, 0.32, 0], [-0.24, 0.9, 0]); tube([-0.06, 0.32, 0], [0.36, 0.76, 0]); tube([-0.22, 0.8, 0], [0.35, 0.86, 0]); tube([0.52, 0.34, 0], [0.33, 0.98, 0]);
    b.tube('brass', '#cfc6b4', [[0.2, 1.0, 0.24], [0.33, 1.02, 0.1], [0.34, 1.0, 0], [0.33, 1.02, -0.1], [0.2, 1.0, -0.24]], 0.01);
    b.box('leather', '#6b3b22', [0.25, 0.05, 0.14], [-0.26, 0.93, 0], { bevel: 0.022, seg: 2 });
    for (let i = 0; i < 6; i++) b.torus('wood', '#a07a4a', 0.13 + i * 0.004, 0.012, [0.55, 0.78 + i * 0.032, 0], { rot: [Math.PI / 2, 0, 0], seg: 16 });
    b.at([0.55, 0.92, 0], 0, () => fern(b, 0.2, 9));
  }, 0, 0);
  // bracket for the hanging sign (the board is drawn with its lettering elsewhere)
  b.tube('iron', paint.iron, [[doorway.w / 2 + 1.35, 2.98, room.z1 + 0.36], [doorway.w / 2 + 1.35, 3.0, room.z1 + 0.9], [doorway.w / 2 + 1.35, 2.98, room.z1 + 1.42]], 0.016);
  // chimney for the stove
  b.box('brick', '#86594a', [0.6, 1.5, 0.6], [8.25, 6.0, 2.9], { bevel: 0.01 });
  b.box('stone', '#7d7469', [0.72, 0.1, 0.72], [8.25, 6.78, 2.9]);
}
