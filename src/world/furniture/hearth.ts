import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';

/** A tall tiled stove. The fire itself is a shader placed behind the arched mouth. */
export function tiledStove(): Piece {
  return {
    colliders: [{ type: 'box', x: 0, z: 0, w: 1.15, d: 0.86, h: 2.4 }],
    build(b) {
      const glaze = ['#74303a', '#7f3840', '#682932', '#8a4246'];
      const tileWall = (w: number, h: number, y: number, z: number, cols: number, rows: number, skip?: (i: number, j: number) => boolean) => {
        const tw = w / cols, th = h / rows;
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          if (skip?.(i, j)) continue;
          b.box('glaze', glaze[Math.floor(b.rnd() * 4)], [tw - 0.007, th - 0.007, 0.035], [-w / 2 + tw * (i + 0.5), y + th * (j + 0.5), z], { bevel: 0.013, vary: 0.12 });
        }
      };
      b.box('stone', paint.stone, [1.2, 0.12, 0.94], [0, 0.06, 0.02], { bevel: 0.02 });
      // lower body, open at the mouth
      b.box('iron', '#1a1614', [1.0, 1.0, 0.1], [0, 0.62, -0.3], { bevel: 0 });
      for (const s of [-1, 1]) b.box('stone', '#6b4a3d', [0.26, 1.0, 0.68], [s * 0.38, 0.62, 0], { bevel: 0 });
      b.box('stone', '#6b4a3d', [0.52, 0.36, 0.68], [0, 0.94, 0], { bevel: 0 });
      tileWall(1.05, 1.0, 0.12, 0.355, 6, 5, (i, j) => (i === 2 || i === 3 || i === 1 || i === 4) && j >= 1 && j <= 2 && !(i === 1 || i === 4));
      for (const s of [-1, 1]) b.at([s * 0.155, 0, 0], (s * Math.PI) / 2, () => tileWall(0.7, 1.0, 0.12, 0.36, 4, 5));
      b.box('glaze', '#5d6a35', [1.16, 0.075, 0.82], [0, 1.15, 0], { bevel: 0.03, seg: 3 });
      // upper tower
      b.box('stone', '#6b4a3d', [0.74, 1.0, 0.52], [0, 1.68, -0.05], { bevel: 0 });
      tileWall(0.78, 0.98, 1.19, 0.222, 5, 5);
      for (const s of [-1, 1]) b.at([s * 0.02, 0, -0.05], (s * Math.PI) / 2, () => tileWall(0.54, 0.98, 1.19, 0.38, 3, 5));
      b.box('glaze', '#5d6a35', [0.92, 0.09, 0.68], [0, 2.2, -0.05], { bevel: 0.035, seg: 3 });
      b.box('glaze', '#74303a', [0.7, 0.1, 0.48], [0, 2.29, -0.05], { bevel: 0.04, seg: 3 });
      // fanlight relief above the mouth
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * (i + 0.5)) / 5;
        b.box('glaze', i % 2 ? '#c99f55' : '#5d6a35', [0.05, 0.13, 0.02], [Math.cos(a) * 0.12, 1.42 + Math.sin(a) * 0.12, 0.246], { rot: [0, 0, a - Math.PI / 2], bevel: 0.008 });
      }
      // iron mouth, brass rail, flue
      const mouthY = 0.52;
      b.box('iron', paint.iron, [0.4, 0.03, 0.05], [0, 0.325, 0.38]);
      b.box('iron', paint.iron, [0.4, 0.03, 0.05], [0, 0.715, 0.38]);
      for (const s of [-1, 1]) b.box('iron', paint.iron, [0.03, 0.42, 0.05], [s * 0.185, mouthY, 0.38]);
      for (let i = 0; i < 3; i++) b.at([-0.05 + i * 0.05, 0.36 + (i % 2) * 0.05, 0.12], i * 0.7, () => b.cyl('wood', '#2a1610', [0.03, 0.034, 0.3], [0, 0, 0], { rot: [0, 0, Math.PI / 2], seg: 8 }));
      b.cyl('brass', paint.brass, [0.01, 0.01, 0.9], [0, 0.22, 0.44], { rot: [0, 0, Math.PI / 2] });
      b.cyl('iron', paint.iron, [0.085, 0.085, 3.4], [0, 3.9, -0.1], { seg: 20 });
      for (const y of [2.5, 3.6]) b.torus('iron', '#3a3632', 0.088, 0.012, [0, y, -0.1], { rot: [Math.PI / 2, 0, 0] });
      // kindling basket and kettle keeping warm on the ledge
      b.at([-0.42, 1.19, 0.26], 0.4, () => {
        b.lathe('ceramic', '#3d524d', [[0, 0], [0.07, 0], [0.085, 0.05], [0.055, 0.12], [0, 0.13]], [0, 0, 0], { seg: 20 });
        b.tube('brass', paint.brass, [[-0.06, 0.1, 0], [-0.05, 0.2, 0], [0.05, 0.2, 0], [0.06, 0.1, 0]], 0.006);
      });
    },
  };
}

export function logBasket(): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.25, h: 0.5 }],
    build(b) {
      for (let i = 0; i < 9; i++) b.torus('wood', '#a07a4a', 0.2 + i * 0.006, 0.017, [0, 0.03 + i * 0.03, 0], { rot: [Math.PI / 2, 0, 0], seg: 22, vary: 0.15 });
      b.cyl('wood', '#8a673c', [0.19, 0.19, 0.02], [0, 0.02, 0], { seg: 20 });
      for (let i = 0; i < 8; i++) {
        const x = Math.cos(i * 2.4) * 0.09, z = Math.sin(i * 2.4) * 0.09;
        b.cyl('wood', '#6a4c33', [0.036, 0.04, 0.4], [x, 0.28, z], { rot: [x * 2.4, 0, -z * 2.4], seg: 8, vary: 0.2 });
        b.cyl('wood', '#d0aa74', [0.03, 0.03, 0.004], [x, 0.482, z], { seg: 8 });
      }
    },
  };
}

/** Cabinet for the record player: the platter turns, so it is drawn separately. */
export function recordCabinet(b: Batch) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl('wood', paint.timber, [0.02, 0.013, 0.16], [x * 0.36, 0.08, z * 0.15], { seg: 8 });
  b.box('wood', paint.walnut, [0.86, 0.46, 0.42], [0, 0.39, 0], { bevel: 0.012 });
  b.box('wood', paint.timber, [0.78, 0.38, 0.02], [0, 0.39, 0.205], { bevel: 0 });
  for (let i = 0; i < 26; i++) b.box('paper', ['#74303a', '#c0913f', '#3d524d', '#d8c49c', '#b0603c'][i % 5], [0.012, 0.3, 0.02], [-0.36 + i * 0.028, 0.37, 0.215], { bevel: 0, vary: 0.25 });
  b.box('wood', paint.oak, [0.46, 0.09, 0.36], [-0.12, 0.665, 0], { bevel: 0.012 });
  b.cyl('iron', '#1c1a19', [0.15, 0.15, 0.012], [-0.16, 0.716, 0], { seg: 32 });
}

export function fire(): Vec3 {
  return [0, 0.51, 0.2];
}
