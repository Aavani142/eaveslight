import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';
import { pot, trailing } from './plants';

const spines = ['#74303a', '#5a2028', '#4b5632', '#626b3c', '#b0603c', '#8a4a2c', '#c0913f', '#3d524d', '#d8c49c', '#6b4429', '#41352b', '#a98a5c'];

/** Fill a shelf from x0 to x1 with books, the odd leaning one, and gaps for objects. */
export function bookRow(b: Batch, x0: number, x1: number, y: number, z: number, maxH: number) {
  let x = x0;
  while (x < x1 - 0.05) {
    const roll = b.rnd();
    if (roll > 0.965 && x < x1 - 0.3) { // a short stack lying flat
      const n = 2 + Math.floor(b.rnd() * 3);
      for (let i = 0; i < n; i++) b.box('leather', spines[Math.floor(b.rnd() * 12)], [0.2 - i * 0.012, 0.032, 0.15], [x + 0.11, y + 0.016 + i * 0.033, z], { bevel: 0.003, rot: [0, (b.rnd() - 0.5) * 0.2, 0] });
      x += 0.24; continue;
    }
    if (roll > 0.945) { x += 0.05; continue; }
    const w = 0.018 + b.rnd() * 0.03, h = maxH * (0.62 + b.rnd() * 0.34), d = 0.14 + b.rnd() * 0.05;
    const c = spines[Math.floor(b.rnd() * 12)];
    const lean = roll > 0.92 ? -0.16 : 0;
    b.box('leather', c, [w, h, d], [x + w / 2 + (lean ? 0.03 : 0), y + h / 2, z + 0.02], { bevel: 0, rot: [0, 0, lean], vary: 0.2 });
    if (b.rnd() > 0.55) for (const t of [0.2, 0.78]) b.box('brass', paint.brass, [w * 0.94, 0.005, 0.003], [x + w / 2, y + h * t, z + 0.02 + d / 2], { bevel: 0 });
    x += w + 0.0015 + (lean ? 0.055 : 0);
  }
}

export function bookcase(width = 4.6, height = 2.66): Piece {
  return {
    colliders: [{ type: 'box', x: 0, z: 0, w: width, d: 0.36, h: height }],
    build(b) {
      const depth = 0.34, bays = 4, bw = width / bays, rows = 6;
      b.box('wood', paint.timber, [width, height, 0.03], [0, height / 2, -depth / 2 + 0.015], { bevel: 0, grain: 1 });
      for (let i = 0; i <= bays; i++) b.box('wood', paint.walnut, [0.045, height, depth], [-width / 2 + i * bw, height / 2, 0], { grain: 1 });
      b.box('wood', paint.walnut, [width + 0.14, 0.09, depth + 0.1], [0, height + 0.02, 0.02], { bevel: 0.024, seg: 2 });
      b.box('wood', paint.walnut, [width + 0.05, 0.12, depth + 0.03], [0, 0.06, 0.01]);
      const rowH = (height - 0.16) / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < bays; i++) {
        const x0 = -width / 2 + i * bw + 0.03, x1 = x0 + bw - 0.06, y = 0.14 + j * rowH;
        b.box('wood', paint.walnut, [bw - 0.045, 0.028, depth - 0.03], [(x0 + x1) / 2, y - 0.014, 0], { grain: 0 });
        const k = (i * 5 + j * 3) % 11;
        if (k === 4) {
          bookRow(b, x0, x0 + bw * 0.52, y, 0, rowH - 0.06);
          b.at([x1 - 0.22, y, 0.03], 0, () => { pot(b, 0.075, 0.11, paint.terracotta); b.at([0, 0.1, 0.04], 0, () => trailing(b, 6, 0.55, 0.1)); });
        } else if (k === 8) {
          bookRow(b, x0 + bw * 0.42, x1, y, 0, rowH - 0.06);
          b.lathe('glaze', '#6a7640', [[0, 0], [0.05, 0], [0.09, 0.09], [0.04, 0.2], [0.05, 0.24]], [x0 + 0.2, y, 0.02], { seg: 20 });
        } else bookRow(b, x0, x1, y, 0, rowH - 0.06);
      }
      // rolling ladder
      b.cyl('brass', paint.brass, [0.013, 0.013, width], [0, height - 0.36, 0.215], { rot: [0, 0, Math.PI / 2], seg: 10 });
      b.at([width / 2 - 0.55, 0, 0.42], 0, () => {
        for (const s of [-1, 1]) b.box('wood', paint.oak, [0.035, 2.42, 0.055], [s * 0.2, 1.18, 0], { grain: 1 });
        for (let i = 0; i < 8; i++) b.box('wood', paint.oak, [0.4, 0.024, 0.075], [0, 0.26 + i * 0.28, 0], { rot: [0.17, 0, 0] });
      }, -0.17);
      // along the top
      bookRow(b, -1.9, -1.2, height + 0.065, 0, 0.26);
      for (const [x, c] of [[-0.6, paint.terracotta], [1.55, '#8c9a6a']] as const) b.at([x, height + 0.065, 0.02], 0, () => { pot(b, 0.1, 0.15, c); b.at([0, 0.14, 0.05], 0, () => trailing(b, 9, 0.85, 0.15)); });
      b.ball('glaze', '#3d524d', 0.13, [0.35, height + 0.25, 0], { seg: 22 });
      b.torus('brass', paint.brass, 0.15, 0.007, [0.35, height + 0.25, 0], { seg: 30, rot: [0, 0.6, 0.4] });
      b.cyl('brass', paint.brass, [0.02, 0.07, 0.07], [0.35, height + 0.09, 0]);
    },
  };
}

/** Turned balustrade along the edge of the library step. Runs along local x. */
export function balustrade(length: number): Piece {
  return {
    colliders: [{ type: 'box', x: 0, z: 0, w: length, d: 0.09, h: 0.8 }],
    build(b) {
      b.box('wood', paint.walnut, [length, 0.045, 0.08], [0, 0.74, 0], { bevel: 0.014, seg: 2 });
      b.box('wood', paint.walnut, [length, 0.03, 0.05], [0, 0.09, 0]);
      const n = Math.max(2, Math.round(length / 0.17));
      for (let i = 0; i <= n; i++) {
        const x = -length / 2 + 0.03 + (i * (length - 0.06)) / n;
        if (i === 0 || i === n) {
          b.box('wood', paint.walnut, [0.07, 0.84, 0.07], [x, 0.42, 0], { grain: 1 });
          b.ball('wood', paint.walnut, 0.046, [x, 0.875, 0], { seg: 12 });
        } else b.lathe('wood', paint.walnut, [[0.011, 0.1], [0.012, 0.2], [0.022, 0.29], [0.011, 0.36], [0.015, 0.5], [0.01, 0.62], [0.013, 0.72]], [x, 0, 0], { seg: 8 });
      }
    },
  };
}

export function deskLamp(b: Batch, pos: Vec3) {
  b.at(pos, 0, () => {
    b.lathe('brass', paint.brass, [[0, 0], [0.075, 0], [0.078, 0.01], [0.02, 0.026], [0.009, 0.05], [0.008, 0.33]], [0, 0, 0], { seg: 22 });
    b.lathe('shade', '#c9803f', [[0.035, 0.44], [0.07, 0.42], [0.125, 0.32], [0.13, 0.31]], [0, 0, 0], { seg: 24 });
    b.ball('bulb', '#ffffff', 0.024, [0, 0.35, 0], { seg: 10 });
  });
}

export function floorLamp(): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.14, h: 1.6 }],
    build(b) {
      b.lathe('brass', paint.brass, [[0, 0], [0.14, 0], [0.145, 0.014], [0.03, 0.036], [0.011, 0.07], [0.01, 1.36]], [0, 0, 0], { seg: 24 });
      b.lathe('shade', '#d9a267', [[0.12, 1.66], [0.13, 1.64], [0.235, 1.35], [0.238, 1.34]], [0, 0, 0], { seg: 32 });
      b.ball('bulb', '#ffffff', 0.032, [0, 1.42, 0], { seg: 10 });
      b.ball('brass', paint.brass, 0.016, [0, 1.7, 0], { seg: 8 });
    },
  };
}
