import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';

export function cup(b: Batch, pos: Vec3, color: string = paint.cream, coffee = true) {
  b.at(pos, b.rnd() * 6, () => {
    b.lathe('ceramic', color, [[0, 0.004], [0.045, 0.005], [0.072, 0.014], [0.074, 0.017], [0.045, 0.01], [0, 0.009]], [0, 0, 0], { seg: 20 });
    b.lathe('ceramic', color, [[0.018, 0.01], [0.03, 0.016], [0.039, 0.04], [0.041, 0.064], [0.0385, 0.064], [0.035, 0.04], [0.02, 0.02]], [0, 0, 0], { seg: 20 });
    b.torus('ceramic', color, 0.016, 0.004, [0.046, 0.042, 0], { seg: 12 });
    if (coffee) b.cyl('ceramic', '#5a3018', [0.037, 0.036, 0.002], [0, 0.055, 0], { seg: 18 });
    b.box('brass', paint.brass, [0.075, 0.003, 0.009], [0.0, 0.018, 0.058], { bevel: 0.001 });
  });
}

function bookOnTable(b: Batch, pos: Vec3, rot: number, color: string) {
  b.at(pos, rot, () => {
    b.box('leather', color, [0.13, 0.006, 0.19], [0, 0.003, 0], { bevel: 0.001 });
    b.box('paper', paint.cream, [0.122, 0.022, 0.182], [0.002, 0.016, 0], { bevel: 0.001 });
    b.box('leather', color, [0.13, 0.006, 0.19], [0, 0.03, 0], { bevel: 0.001 });
  });
}

function budVase(b: Batch, pos: Vec3, color: string, bloom: string) {
  b.at(pos, b.rnd() * 6, () => {
    b.lathe('ceramic', color, [[0, 0], [0.026, 0.002], [0.034, 0.03], [0.022, 0.07], [0.011, 0.09], [0.014, 0.105], [0.01, 0.105]], [0, 0, 0], { seg: 16 });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1, r = 0.03 + i * 0.012, h = 0.21 + i * 0.035;
      b.tube('leaf', paint.leaf, [[0, 0.09, 0], [Math.cos(a) * r * 0.4, 0.15, Math.sin(a) * r * 0.4], [Math.cos(a) * r, h, Math.sin(a) * r]], 0.0022, { steps: 6, seg: 4 });
      b.ball('paper', bloom, 0.013, [Math.cos(a) * r, h, Math.sin(a) * r], { seg: 8 });
      for (let k = 0; k < 6; k++) {
        const q = (k / 6) * Math.PI * 2;
        b.ball('paper', bloom, 0.011, [Math.cos(a) * r + Math.cos(q) * 0.015, h - 0.003, Math.sin(a) * r + Math.sin(q) * 0.015], { seg: 6, scale: [1, 0.5, 1] });
      }
    }
  });
}

export function roundTable(r = 0.38, setting: 'one' | 'two' | 'book' = 'two'): Piece {
  const cups: Vec3[] = setting === 'two' ? [[-0.17, 0.756, 0.09], [0.18, 0.756, -0.06]] : [[0.13, 0.756, 0.13]];
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: r - 0.02, h: 0.76 }],
    steam: cups.map(([x, y, z]) => [x, y + 0.07, z]),
    build(b) {
      b.lathe('iron', paint.iron, [[0.23, 0], [0.235, 0.012], [0.2, 0.026], [0.06, 0.05], [0.028, 0.1], [0.024, 0.32], [0.036, 0.36], [0.024, 0.4], [0.022, 0.64], [0.05, 0.69], [0.13, 0.715]], [0, 0, 0], { seg: 24 });
      b.lathe('wood', paint.oak, [[0, 0.755], [r - 0.012, 0.755], [r, 0.747], [r, 0.726], [r - 0.01, 0.718], [0, 0.718]], [0, 0, 0], { seg: 40, grain: 0 });
      b.torus('brass', paint.brass, r, 0.005, [0, 0.737, 0], { rot: [Math.PI / 2, 0, 0], seg: 48 });
      cups.forEach((c, i) => cup(b, c, i ? '#8c9a6a' : paint.cream));
      if (setting === 'book') bookOnTable(b, [-0.13, 0.756, -0.02], 0.4, paint.burgundy);
      budVase(b, [0.0, 0.756, -0.15], setting === 'one' ? paint.burgundy : '#6f7a48', setting === 'two' ? '#e2b6a0' : '#e8d9b0');
    },
  };
}

/** One wide elm board on trestles: the table strangers end up sharing. */
export function communalTable(length = 3.4, depth = 0.98): Piece {
  const steam: Vec3[] = [[-1.15, 0.83, 0.28], [0.12, 0.83, -0.3], [1.2, 0.83, 0.26]];
  return {
    colliders: [{ type: 'box', x: 0, z: 0, w: length, d: depth, h: 0.78 }],
    steam,
    build(b) {
      for (let i = 0; i < 4; i++) {
        const w = depth / 4;
        b.box('wood', paint.oak, [length - (i % 2) * 0.05, 0.055, w - 0.003], [(i % 2) * 0.01, 0.735, -depth / 2 + w * (i + 0.5)], { bevel: 0.007, vary: 0.13 });
      }
      for (const s of [-1, 1]) {
        const x = s * (length / 2 - 0.42);
        b.box('wood', paint.walnut, [0.09, 0.07, 0.8], [x, 0.675, 0]);
        for (const z of [-1, 1]) b.box('wood', paint.walnut, [0.07, 0.68, 0.08], [x, 0.335, z * 0.25], { rot: [-z * 0.18, 0, 0] });
        b.box('wood', paint.walnut, [0.06, 0.07, 0.6], [x, 0.2, 0]);
      }
      b.box('wood', paint.walnut, [length - 0.84, 0.09, 0.045], [0, 0.2, 0]);
      b.box('fabric', paint.cream, [1.35, 0.004, 0.36], [0, 0.765, 0], { bevel: 0 });
      for (const s of [-1, 1]) b.box('fabric', paint.terracotta, [0.045, 0.005, 0.36], [s * 0.58, 0.7655, 0], { bevel: 0 });
      // stoneware jug with olive branches
      b.lathe('ceramic', '#cdb793', [[0, 0], [0.07, 0.003], [0.1, 0.06], [0.105, 0.12], [0.07, 0.2], [0.048, 0.24], [0.058, 0.275], [0.05, 0.275]], [0, 0.767, 0], { seg: 24 });
      b.torus('ceramic', '#cdb793', 0.05, 0.01, [0.1, 0.95, 0], { seg: 16 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.2 + b.rnd() * 0.2, h = 1.35 + b.rnd() * 0.34;
        const end: Vec3 = [Math.cos(a) * r, h, Math.sin(a) * r];
        b.tube('wood', paint.timber, [[0, 1, 0], [end[0] * 0.35, (h + 1) / 2 + 0.05, end[2] * 0.35], end], 0.0035, { steps: 8, seg: 4 });
        for (let k = 0; k < 11; k++) {
          const t = 0.3 + (k / 11) * 0.72;
          b.at([end[0] * t * t, 1 + (h - 1) * t, end[2] * t * t], a + (k % 2 ? 1.3 : -1.3), () => {
            b.ball('leaf', k % 3 ? '#7d8a5c' : '#96a072', 0.04, [0, 0.0, 0.035], { seg: 6, scale: [0.24, 0.07, 1], rot: [-0.45, 0, 0], vary: 0.2 });
          });
        }
      }
      steam.forEach(([x, , z], i) => cup(b, [x, 0.764, z], i === 1 ? '#a9583c' : paint.cream));
      bookOnTable(b, [-0.72, 0.766, 0.27], 0.3, '#3f5a56');
      bookOnTable(b, [0.68, 0.766, -0.28], -0.5, paint.ochre);
      // a cake stand under glass
      b.at([1.0, 0.765, -0.14], 0, () => {
        b.lathe('ceramic', paint.cream, [[0, 0], [0.06, 0.004], [0.018, 0.03], [0.016, 0.08], [0.12, 0.1], [0.135, 0.112], [0, 0.106]], [0, 0, 0], { seg: 28 });
        b.cyl('paper', '#8a4a26', [0.092, 0.095, 0.06], [0, 0.138, 0], { seg: 24 });
        b.cyl('ceramic', '#f0dfc3', [0.094, 0.093, 0.014], [0, 0.174, 0], { seg: 24 });
        b.lathe('clearGlass', '#ffffff', [[0.118, 0.11], [0.118, 0.19], [0.09, 0.235], [0.0, 0.25]], [0, 0, 0], { seg: 28 });
        b.ball('brass', paint.brass, 0.013, [0, 0.262, 0], { seg: 10 });
      });
    },
  };
}

export function coffeeTable(): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.46, h: 0.42 }],
    steam: [[0.2, 0.48, 0.12]],
    build(b) {
      b.lathe('wood', paint.walnut, [[0, 0.4], [0.47, 0.4], [0.49, 0.388], [0.485, 0.365], [0.44, 0.352], [0, 0.352]], [0, 0, 0], { seg: 40, grain: 0 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.3;
        b.cyl('wood', paint.walnut, [0.026, 0.016, 0.37], [Math.cos(a) * 0.32, 0.18, Math.sin(a) * 0.32], { rot: [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16], seg: 10 });
      }
      bookOnTable(b, [-0.14, 0.401, -0.08], 0.5, '#44584f');
      bookOnTable(b, [-0.13, 0.434, -0.09], 0.15, paint.terracotta);
      cup(b, [0.2, 0.401, 0.12], '#7a2f35');
      b.lathe('ceramic', '#b98f5a', [[0, 0], [0.05, 0.002], [0.075, 0.05], [0.055, 0.1], [0.03, 0.12]], [0.05, 0.401, -0.25], { seg: 18 });
    },
  };
}

export function studyDesk(length = 2.7): Piece {
  return {
    colliders: [{ type: 'box', x: 0, z: 0, w: length, d: 0.62, h: 0.75 }],
    steam: [[0.32, 0.81, 0.1]],
    build(b) {
      b.box('wood', paint.walnut, [length, 0.04, 0.64], [0, 0.735, 0], { bevel: 0.01 });
      b.box('leather', paint.oliveDeep, [length - 0.24, 0.003, 0.42], [0, 0.756, 0.04], { bevel: 0 });
      b.box('wood', paint.walnut, [length - 0.1, 0.09, 0.03], [0, 0.67, 0.25]);
      for (const x of [-1, 0, 1]) {
        b.box('wood', paint.walnut, [0.05, 0.71, 0.54], [x * (length / 2 - 0.08), 0.355, -0.02]);
      }
      for (const s of [-1, 1]) {
        b.box('wood', paint.oak, [0.5, 0.065, 0.012], [s * 0.67, 0.67, 0.27], { bevel: 0.004 });
        b.ball('brass', paint.brass, 0.012, [s * 0.67, 0.67, 0.285], { seg: 8 });
        // open notebook, pencil
        for (const p of [-1, 1]) b.box('paper', '#f1e6cc', [0.14, 0.008, 0.2], [s * 0.67 + p * 0.071, 0.763, 0.1], { bevel: 0.002, rot: [0, 0, -p * 0.05] });
        b.cyl('wood', paint.ochre, [0.004, 0.004, 0.16], [s * 0.67 + 0.18, 0.762, 0.12], { rot: [Math.PI / 2, 0, 0.4], seg: 6 });
      }
      cup(b, [0.32, 0.757, 0.1], paint.cream);
      // books held between the desks
      let x = -0.16;
      for (let i = 0; i < 7; i++) {
        const w = 0.022 + b.rnd() * 0.022, h = 0.17 + b.rnd() * 0.07;
        b.box('leather', [paint.burgundy, paint.olive, paint.ochre, '#3f5a56', paint.clay][i % 5], [w, h, 0.14], [x + w / 2, 0.757 + h / 2, -0.2], { bevel: 0.003 });
        x += w + 0.001;
      }
    },
  };
}
