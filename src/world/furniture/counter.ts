import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';
import { cup } from './tables';
import { trailing, pot } from './plants';

/** Run of cabinet along local x. Front faces +z. */
function cabinet(b: Batch, len: number, height: number, depth: number, front: 'tile' | 'panel', overhang = 0.08) {
  b.box('wood', paint.timber, [len, height - 0.05, depth], [0, (height - 0.05) / 2, 0], { bevel: 0.003 });
  b.box('wood', paint.walnut, [len + 0.06, 0.055, depth + overhang + 0.05], [0, height - 0.02, overhang / 2], { bevel: 0.016, seg: 2, grain: 0 });
  b.box('iron', paint.iron, [len, 0.1, 0.02], [0, 0.05, depth / 2 + 0.004], { bevel: 0 });
  if (front === 'tile') {
    const cols = Math.round(len / 0.13), w = len / cols, rows = 4, h = (height - 0.2) / rows;
    const glaze = ['#5d6a35', '#6a7640', '#525f30', '#747d46', '#4a552b'];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      b.box('glaze', glaze[Math.floor(b.rnd() * 5)], [w - 0.006, h - 0.006, 0.022], [-len / 2 + w * (i + 0.5), 0.11 + h * (j + 0.5), depth / 2 + 0.01], { bevel: 0.009, vary: 0.14 });
    }
  } else {
    const n = Math.max(1, Math.round(len / 0.62)), w = len / n;
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + w * (i + 0.5);
      b.box('wood', paint.olive, [w - 0.02, height - 0.18, 0.02], [x, height / 2 + 0.01, depth / 2 + 0.008], { grain: 1 });
      b.box('wood', paint.oliveDeep, [w - 0.16, height - 0.36, 0.014], [x, height / 2 + 0.01, depth / 2 + 0.02], { grain: 1, bevel: 0.006 });
    }
    b.box('brass', paint.brass, [len, 0.02, 0.012], [0, height - 0.075, depth / 2 + 0.022], { bevel: 0.004 });
  }
}

/** A lever machine with a brass boiler lying across its shoulders. Barista side is -z. */
function espressoMachine(b: Batch) {
  b.box('ceramic', '#7a2f35', [0.86, 0.09, 0.44], [0, 0.09, 0], { bevel: 0.03, seg: 3 });
  for (const x of [-0.36, 0.36]) for (const z of [-0.15, 0.15]) b.cyl('brass', paint.brass, [0.018, 0.024, 0.05], [x, 0.025, z]);
  b.box('ceramic', '#7a2f35', [0.8, 0.26, 0.16], [0, 0.26, 0.1], { bevel: 0.03, seg: 3 });
  b.cyl('brass', paint.brass, [0.125, 0.125, 0.78], [0, 0.45, 0.04], { rot: [0, 0, Math.PI / 2], seg: 28 });
  for (const s of [-1, 1]) {
    b.ball('brass', paint.brass, 0.125, [s * 0.39, 0.45, 0.04], { scale: [0.35, 1, 1], seg: 20 });
    b.torus('brass', '#e0bb74', 0.127, 0.009, [s * 0.24, 0.45, 0.04], { rot: [0, Math.PI / 2, 0], seg: 28 });
    b.cyl('brass', paint.brass, [0.045, 0.045, 0.09], [s * 0.2, 0.35, -0.1], { seg: 18 });
    b.cyl('iron', '#1f1c1a', [0.011, 0.014, 0.16], [s * 0.2, 0.3, -0.24], { rot: [Math.PI / 2 - 0.15, 0, 0] });
    b.cyl('brass', '#d9d2c4', [0.036, 0.03, 0.03], [s * 0.2, 0.295, -0.1], { seg: 16 });
    b.cyl('brass', paint.brass, [0.009, 0.009, 0.3], [s * 0.2, 0.6, -0.14], { rot: [-0.25, 0, 0] });
    b.cyl('wood', paint.walnut, [0.018, 0.013, 0.1], [s * 0.2, 0.77, -0.185], { rot: [-0.25, 0, 0] });
    b.tube('brass', '#d9d2c4', [[s * 0.4, 0.4, -0.06], [s * 0.45, 0.36, -0.15], [s * 0.44, 0.18, -0.17]], 0.007);
  }
  b.cyl('ceramic', paint.cream, [0.05, 0.05, 0.015], [0, 0.3, 0.187], { rot: [Math.PI / 2, 0, 0], seg: 24 });
  b.torus('brass', paint.brass, 0.05, 0.006, [0, 0.3, 0.195], { seg: 24 });
  b.box('iron', '#221f1d', [0.003, 0.035, 0.003], [0.008, 0.31, 0.197], { bevel: 0, rot: [0, 0, -0.6] });
  b.box('brass', '#d9d2c4', [0.6, 0.012, 0.2], [0, 0.14, -0.13], { bevel: 0.003 });
  for (let i = 0; i < 6; i++) b.lathe('ceramic', i % 2 ? paint.cream : '#8c9a6a', [[0.02, 0], [0.034, 0.02], [0.036, 0.05], [0.032, 0.05], [0.018, 0.008]], [-0.25 + i * 0.1, 0.575, 0.05], { seg: 14 });
}

function grinder(b: Batch, pos: Vec3) {
  b.at(pos, 0, () => {
    b.box('ceramic', '#3f472c', [0.17, 0.06, 0.24], [0, 0.03, 0], { bevel: 0.02, seg: 2 });
    b.lathe('ceramic', '#3f472c', [[0.06, 0.05], [0.055, 0.2], [0.08, 0.27], [0.08, 0.33], [0.05, 0.35]], [0, 0, 0.02], { seg: 20 });
    b.lathe('clearGlass', '#fff4e0', [[0.05, 0.35], [0.1, 0.48], [0.1, 0.55]], [0, 0, 0.02], { seg: 20 });
    b.lathe('paper', '#3b2114', [[0, 0.35], [0.05, 0.36], [0.085, 0.45], [0, 0.46]], [0, 0, 0.02], { seg: 16 });
    b.cyl('brass', paint.brass, [0.1, 0.103, 0.02], [0, 0.56, 0.02], { seg: 20 });
  });
}

function pastry(b: Batch, kind: number, pos: Vec3) {
  b.at(pos, b.rnd() * 3, () => {
    if (kind === 0) { // croissant
      for (let i = -3; i <= 3; i++) b.ball('paper', i % 2 ? '#b8722f' : '#cc8a42', 0.026 - Math.abs(i) * 0.0045, [i * 0.019, 0.022 - Math.abs(i) * 0.002, Math.abs(i) * Math.abs(i) * 0.0035], { seg: 8 });
    } else if (kind === 1) { // tart
      b.cyl('paper', '#b9793c', [0.045, 0.037, 0.022], [0, 0.011, 0], { seg: 16 });
      for (let i = 0; i < 6; i++) b.ball('glaze', '#7c1f2c', 0.013, [Math.cos(i) * 0.022, 0.027, Math.sin(i) * 0.022], { seg: 8 });
    } else if (kind === 2) { // bun
      b.ball('paper', '#a9612c', 0.045, [0, 0.022, 0], { scale: [1, 0.7, 1], seg: 14 });
      b.ball('ceramic', '#f3e6cf', 0.028, [0, 0.045, 0], { scale: [1, 0.35, 1], seg: 10 });
    } else { // loaf slice
      b.box('paper', '#8a5029', [0.05, 0.055, 0.1], [0, 0.028, 0], { bevel: 0.014, seg: 2 });
    }
  });
}

function pastryCase(b: Batch) {
  const W = 1.3, D = 0.42;
  b.box('wood', paint.walnut, [W, 0.05, D], [0, 0.025, 0]);
  b.box('wood', paint.walnut, [W, 0.03, D], [0, 0.49, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('brass', paint.brass, [0.016, 0.44, 0.016], [x * (W / 2 - 0.012), 0.265, z * (D / 2 - 0.012)], { bevel: 0.003 });
  b.box('clearGlass', '#ffffff', [W - 0.03, 0.43, 0.004], [0, 0.265, D / 2 - 0.012], { bevel: 0 });
  for (const x of [-1, 1]) b.box('clearGlass', '#ffffff', [0.004, 0.43, D - 0.03], [x * (W / 2 - 0.012), 0.265, 0], { bevel: 0 });
  b.box('clearGlass', '#ffffff', [W - 0.04, 0.005, D - 0.06], [0, 0.27, -0.01], { bevel: 0 });
  b.box('bulb', '#ffffff', [W - 0.1, 0.01, 0.012], [0, 0.468, D / 2 - 0.035], { bevel: 0 });
  for (let lvl = 0; lvl < 2; lvl++) for (let g = 0; g < 4; g++) {
    const x = -0.47 + g * 0.31, y = lvl ? 0.275 : 0.052;
    b.cyl('ceramic', g % 2 ? paint.cream : '#c7a983', [0.13, 0.11, 0.01], [x, y + 0.005, 0], { seg: 22 });
    for (let i = 0; i < 4; i++) pastry(b, (g + lvl) % 4, [x + (i % 2 ? 0.055 : -0.05), y + 0.012, (i < 2 ? -0.05 : 0.055)]);
  }
}

function jar(b: Batch, pos: Vec3, r: number, h: number, fill: string) {
  b.cyl('paper', fill, [r * 0.9, r * 0.9, h * 0.72], [pos[0], pos[1] + h * 0.38, pos[2]], { seg: 14 });
  b.cyl('clearGlass', '#ffffff', [r, r, h], [pos[0], pos[1] + h / 2, pos[2]], { seg: 16 });
  b.cyl('wood', paint.oakPale, [r * 0.95, r * 0.95, 0.025], [pos[0], pos[1] + h + 0.01, pos[2]], { seg: 14 });
}

/**
 * Coffee bar, pastry return and reception desk as one continuous counter.
 * Built in room coordinates because it is fitted to the building.
 */
export function counters(): Piece {
  return {
    colliders: [
      { type: 'box', x: -6.23, z: -1.5, w: 0.86, d: 6.9, h: 1.08 },
      { type: 'box', x: -5.05, z: 1.75, w: 2.2, d: 0.62, h: 1.08 },
      { type: 'box', x: -4.2, z: 3.1, w: 0.7, d: 2.9, h: 1.08 },
      { type: 'box', x: -4.2, z: 5.3, w: 0.1, d: 1.5, h: 0.95 },
      { type: 'box', x: -8.7, z: -1.7, w: 0.6, d: 8, h: 0.95 },
    ],
    steam: [[-6.36, 1.4, -0.98], [-6.36, 1.4, -0.55], [-8.6, 1.32, -2.6]],
    build(b) {
      const quarter = Math.PI / 2;
      b.at([-6.35, 0, -1.55], quarter, () => cabinet(b, 6.7, 1.08, 0.5, 'tile', 0.22));
      b.at([-5.15, 0, 1.8], Math.PI, () => cabinet(b, 2.1, 1.08, 0.5, 'tile'));
      b.at([-4.25, 0, 3.05], quarter, () => cabinet(b, 2.95, 1.08, 0.5, 'panel'));
      b.at([-6.2, 0, -1.55], quarter, () => { // brass foot rail
        b.cyl('brass', paint.brass, [0.018, 0.018, 6.4], [0, 0.2, 0.17], { rot: [0, 0, quarter], seg: 10 });
        for (let i = 0; i < 6; i++) b.cyl('brass', paint.brass, [0.012, 0.012, 0.16], [-3 + i * 1.2, 0.2, 0.1], { rot: [quarter, 0, 0], seg: 8 });
      });
      // staff gate
      b.box('wood', paint.olive, [0.045, 0.75, 1.36], [-4.2, 0.53, 5.27]);
      for (let i = 0; i < 6; i++) b.box('wood', paint.oliveDeep, [0.06, 0.6, 0.02], [-4.2, 0.53, 4.75 + i * 0.21], { bevel: 0.002 });
      b.box('wood', paint.walnut, [0.09, 0.04, 1.4], [-4.2, 0.925, 5.27]);

      // on the bar
      b.at([-6.36, 1.08, -0.75], quarter, () => espressoMachine(b));
      grinder(b, [-6.38, 1.08, 0.1]); grinder(b, [-6.38, 1.08, 0.42]);
      b.at([-5.2, 1.08, 1.8], Math.PI, () => pastryCase(b));
      for (let i = 0; i < 3; i++) cup(b, [-6.02, 1.082, -3.7 + i * 0.95], i === 1 ? '#a9583c' : paint.cream);
      for (let s = 0; s < 3; s++) for (let i = 0; i < 5 - s; i++) b.lathe('ceramic', s % 2 ? '#c7a983' : paint.cream, [[0.02, 0], [0.037, 0.02], [0.04, 0.055], [0.035, 0.055], [0.02, 0.008]], [-6.42, 1.083 + i * 0.03, -1.75 - s * 0.11], { seg: 16 });
      // pour-over stand
      b.at([-6.35, 1.08, -2.6], quarter, () => {
        b.box('wood', paint.walnut, [0.56, 0.02, 0.17], [0, 0.01, 0]);
        b.box('wood', paint.walnut, [0.56, 0.02, 0.12], [0, 0.29, 0]);
        for (const s of [-1, 1]) b.cyl('brass', paint.brass, [0.008, 0.008, 0.28], [s * 0.25, 0.15, 0]);
        for (const s of [-0.13, 0.13]) {
          b.lathe('ceramic', paint.cream, [[0.018, 0.27], [0.03, 0.3], [0.065, 0.385], [0.061, 0.385], [0.02, 0.3]], [s, 0, 0], { seg: 20 });
          b.lathe('clearGlass', '#ffffff', [[0.055, 0.02], [0.06, 0.05], [0.032, 0.14], [0.04, 0.17]], [s, 0, 0], { seg: 18 });
          b.cyl('ceramic', '#3b1d10', [0.045, 0.054, 0.05], [s, 0.047, 0], { seg: 16 });
        }
      });

      // back bar and shelves on the west wall
      b.at([-8.72, 0, -1.7], quarter, () => {
        cabinet(b, 8, 0.93, 0.5, 'panel', 0.03);
        // hand-made tile splashback
        const tones = ['#ead9ba', '#dfc9a3', '#e6d2ab', '#d7bd92', '#c98a5e'];
        for (let i = 0; i < 53; i++) for (let j = 0; j < 4; j++) {
          const w = 8 / 53;
          b.box('glaze', b.rnd() > 0.95 ? tones[4] : tones[Math.floor(b.rnd() * 4)], [w - 0.005, 0.142, 0.014], [-4 + w * (i + 0.5), 1.01 + j * 0.148, -0.26], { bevel: 0.005, vary: 0.08 });
        }
        for (const y of [1.62, 2.06]) {
          b.box('wood', paint.walnut, [7.6, 0.04, 0.27], [0, y, -0.13], { grain: 0 });
          for (let i = 0; i < 6; i++) {
            const x = -3.6 + i * 1.44;
            b.tube('brass', paint.brass, [[x, y - 0.02, -0.02], [x, y - 0.06, -0.14], [x, y - 0.18, -0.25]], 0.009, { steps: 8 });
          }
        }
        const fills = ['#4a2816', '#7a5230', '#2f1a10', '#b98a4e', '#6a7640', '#8d3a2c'];
        for (let i = 0; i < 34; i++) {
          const x = -3.65 + i * 0.222;
          if (i % 9 === 4) { b.at([x, 2.08, -0.13], 0, () => { pot(b, 0.075, 0.11, i % 2 ? paint.terracotta : '#8c9a6a'); b.at([0, 0.1, 0.02], 0, () => trailing(b, 6, 0.5, 0.09)); }); continue; }
          if (i % 3 === 0) jar(b, [x, 2.08, -0.13], 0.055, 0.17 + b.rnd() * 0.08, fills[i % 6]);
          else if (i % 3 === 1) b.lathe('glaze', ['#5b2a2a', '#4c5a30', '#7d5a2a'][i % 3 + (i % 2 ? 0 : 0)], [[0, 0], [0.036, 0], [0.038, 0.14], [0.014, 0.2], [0.014, 0.27], [0, 0.27]], [x, 2.08, -0.13], { seg: 14 });
          else for (let k = 0; k < 3; k++) b.lathe('ceramic', k ? paint.cream : '#b98f5a', [[0.02, 0], [0.04, 0.02], [0.042, 0.055], [0.037, 0.055], [0.02, 0.008]], [x, 2.08 + k * 0.035, -0.13], { seg: 14 });
        }
        for (let i = 0; i < 30; i++) {
          const x = -3.6 + i * 0.25;
          if (i % 7 === 3) jar(b, [x, 1.64, -0.13], 0.07, 0.24, fills[(i * 5) % 6]);
          else if (i % 7 === 5) b.cyl('brass', i % 2 ? paint.brass : '#b96f43', [0.055, 0.055, 0.16], [x, 1.72, -0.13], { seg: 18 });
          else for (let k = 0; k < 2 + (i % 3); k++) b.lathe('ceramic', ['#ead9ba', '#a9583c', '#8c9a6a'][i % 3], [[0.02, 0], [0.042, 0.02], [0.045, 0.058], [0.04, 0.058], [0.02, 0.008]], [x, 1.64 + k * 0.034, -0.13], { seg: 14 });
        }
        for (let i = 0; i < 9; i++) { // mugs on hooks
          b.torus('brass', paint.brass, 0.012, 0.0025, [-3.2 + i * 0.8, 1.585, -0.05], { seg: 10 });
          b.lathe('ceramic', i % 2 ? '#a9583c' : paint.cream, [[0, 0], [0.036, 0.002], [0.038, 0.08], [0.034, 0.08], [0.033, 0.01]], [-3.2 + i * 0.8, 1.485, -0.05], { seg: 14 });
        }
        // copper kettle, bread, sacks of beans, sink tap
        b.at([0.9, 0.95, 0], 0.5, () => {
          b.lathe('brass', '#b96f43', [[0, 0], [0.1, 0.002], [0.115, 0.05], [0.085, 0.14], [0.04, 0.17], [0, 0.175]], [0, 0, 0], { seg: 24 });
          b.tube('brass', '#b96f43', [[0.09, 0.05, 0], [0.16, 0.08, 0], [0.17, 0.17, 0], [0.21, 0.19, 0]], 0.009);
          b.tube('wood', paint.timber, [[-0.07, 0.15, 0], [-0.08, 0.25, 0], [0.04, 0.26, 0], [0.05, 0.16, 0]], 0.009);
        });
        b.tube('brass', paint.brass, [[-1.2, 0.93, -0.14], [-1.2, 1.2, -0.14], [-1.2, 1.26, -0.05], [-1.2, 1.19, 0.03]], 0.013);
        for (const [x, s] of [[2.6, 1], [3.0, 0.85], [-2.7, 0.9]] as const) b.box('fabric', '#b89a6c', [0.24 * s, 0.34 * s, 0.18 * s], [x, 0.93 + 0.17 * s, -0.05], { bevel: 0.05, seg: 3, rot: [0, b.rnd(), 0] });
      });

      // reception: blotter, guest cards, brass lamp and flowers (the bell is animated separately)
      b.box('leather', paint.oxblood, [0.36, 0.008, 0.5], [-4.2, 1.092, 3.1], { bevel: 0.002 });
      b.box('paper', '#f1e6cc', [0.2, 0.02, 0.28], [-4.2, 1.106, 3.1], { bevel: 0.003 });
      b.at([-4.28, 1.088, 3.95], 0, () => {
        b.lathe('ceramic', '#8c9a6a', [[0, 0], [0.06, 0], [0.085, 0.07], [0.05, 0.17], [0.065, 0.21]], [0, 0, 0], { seg: 22 });
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, r = 0.05 + b.rnd() * 0.13, h = 0.34 + b.rnd() * 0.2;
          b.tube('leaf', paint.leaf, [[0, 0.18, 0], [Math.cos(a) * r * 0.5, h * 0.75, Math.sin(a) * r * 0.5], [Math.cos(a) * r, h, Math.sin(a) * r]], 0.0025, { steps: 5, seg: 4 });
          const c = ['#c4715a', '#e6cfa6', '#7a2f3b', '#d59a5b'][i % 4];
          b.ball('paper', c, 0.03, [Math.cos(a) * r, h, Math.sin(a) * r], { seg: 8, scale: [1, 0.75, 1] });
          b.ball('paper', c, 0.02, [Math.cos(a) * r, h + 0.016, Math.sin(a) * r], { seg: 8 });
        }
      });
    },
  };
}
