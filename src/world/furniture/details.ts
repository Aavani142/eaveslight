import * as THREE from 'three';
import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';

export function coatStand(): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.24, h: 1.7 }],
    build(b) {
      b.cyl('wood', paint.walnut, [0.02, 0.026, 1.75], [0, 0.88, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.3, c = Math.cos(a), s = Math.sin(a);
        b.tube('wood', paint.walnut, [[0, 0.22, 0], [c * 0.13, 0.16, s * 0.13], [c * 0.25, 0.015, s * 0.25]], 0.015);
        b.tube('wood', paint.walnut, [[0, 1.58, 0], [c * 0.12, 1.56, s * 0.12], [c * 0.18, 1.68, s * 0.18]], 0.011);
        b.ball('brass', paint.brass, 0.015, [c * 0.18, 1.69, s * 0.18], { seg: 8 });
      }
      // coats: soft tapered folds
      for (const [a, col, L] of [[0.3, '#8a5a3a', 0.95], [1.87, '#3f472c', 0.82]] as const) {
        b.at([Math.cos(a) * 0.17, 1.6, Math.sin(a) * 0.17], -a + Math.PI / 2, () => {
          b.lathe('fabric', col, [[0.02, 0.02], [0.08, -0.05], [0.13, -0.2], [0.14, -L * 0.7], [0.17, -L], [0.15, -L]], [0, 0, 0], { seg: 14, scale: [1.15, 1, 0.55] });
          for (const s of [-1, 1]) b.cyl('fabric', col, [0.042, 0.05, 0.55], [s * 0.16, -0.38, 0], { rot: [0, 0, s * 0.08], seg: 10 });
        });
      }
      b.tube('fabric', paint.burgundy, [[-0.17, 1.62, -0.05], [-0.2, 1.3, -0.06], [-0.18, 0.95, -0.05]], 0.032, { steps: 12 });
    },
  };
}

export function umbrellaStand(): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.17, h: 0.8 }],
    build(b) {
      b.lathe('glaze', '#3d524d', [[0, 0], [0.12, 0], [0.13, 0.02], [0.14, 0.48], [0.15, 0.5], [0.13, 0.5]], [0, 0, 0], { seg: 24 });
      const cols = [paint.burgundy, paint.ochre, '#2f3b33'];
      cols.forEach((c, i) => {
        const a = i * 2.1;
        b.at([Math.cos(a) * 0.05, 0.03, Math.sin(a) * 0.05], 0, () => {
          b.lathe('fabric', c, [[0.006, 0], [0.03, 0.3], [0.04, 0.52], [0.014, 0.66]], [0, 0, 0], { seg: 10 });
          b.cyl('wood', paint.walnut, [0.008, 0.008, 0.2], [0, 0.74, 0], { seg: 6 });
          b.tube('wood', paint.walnut, [[0, 0.82, 0], [0.01, 0.88, 0], [0.045, 0.9, 0], [0.07, 0.86, 0]], 0.009);
        }, Math.sin(a) * 0.13, -Math.cos(a) * 0.13);
      });
    },
  };
}

/** Pleated linen pendant. Origin is where the cord meets the beam. */
export function pendant(b: Batch, cord: number, r = 0.27) {
  b.cyl('iron', '#2a2320', [0.005, 0.005, cord], [0, -cord / 2, 0], { seg: 5 });
  b.at([0, -cord, 0], 0, () => {
    b.cyl('brass', paint.brass, [0.02, 0.034, 0.08], [0, 0.0, 0], { seg: 14 });
    const pts: [number, number][] = [[0.045, 0], [r * 0.42, -0.035], [r * 0.78, -0.11], [r * 0.97, -0.2], [r, -0.235]];
    b.lathe('shade', '#e0aa6c', pts, [0, 0, 0], { seg: 40 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      b.tube('shade', '#b97a40', pts.map(([q, y]) => [Math.cos(a) * (q + 0.002), y + 0.001, Math.sin(a) * (q + 0.002)] as Vec3), 0.0028, { steps: 6, seg: 3 });
    }
    b.torus('brass', paint.brass, r, 0.006, [0, -0.237, 0], { rot: [Math.PI / 2, 0, 0], seg: 40 });
    b.ball('bulb', '#ffffff', 0.042, [0, -0.15, 0], { seg: 14 });
  });
}

/** Wall lantern used beside the door and between windows. Projects along +z. */
export function wallLantern(b: Batch, pos: Vec3, rot: number) {
  b.at(pos, rot, () => {
    b.box('iron', paint.iron, [0.08, 0.2, 0.02], [0, 0.05, 0.01]);
    b.tube('iron', paint.iron, [[0, 0.1, 0.02], [0, 0.2, 0.08], [0, 0.17, 0.16]], 0.008);
    b.at([0, -0.06, 0.16], 0, () => {
      b.cyl('iron', paint.iron, [0.02, 0.09, 0.06], [0, 0.2, 0], { seg: 6 });
      b.cyl('shade', '#f0b56a', [0.066, 0.05, 0.17], [0, 0.085, 0], { seg: 6 });
      for (let i = 0; i < 6; i++) b.cyl('iron', paint.iron, [0.004, 0.004, 0.18], [Math.cos((i * Math.PI) / 3 + 0.52) * 0.062, 0.085, Math.sin((i * Math.PI) / 3 + 0.52) * 0.062], { rot: [Math.sin((i * Math.PI) / 3 + 0.52) * 0.09, 0, -Math.cos((i * Math.PI) / 3 + 0.52) * 0.09], seg: 4 });
      b.cyl('iron', paint.iron, [0.055, 0.03, 0.03], [0, -0.012, 0], { seg: 6 });
      b.ball('bulb', '#ffffff', 0.026, [0, 0.08, 0], { seg: 8 });
    });
  });
}

/** The house cat, asleep. Drawn on its own so it can breathe. */
export function cat(b: Batch) {
  const fur = '#a8693a', dark = '#7d4826', pale = '#e4cda6';
  b.ball('fabric', fur, 0.17, [0, 0.075, 0], { scale: [1.18, 0.56, 0.92], seg: 22 });
  b.ball('fabric', fur, 0.115, [-0.1, 0.09, 0.03], { scale: [1, 0.72, 1.05], seg: 18 });
  for (let i = 0; i < 6; i++) { // tabby stripes hug the back
    const x = -0.1 + i * 0.045;
    b.torus('fabric', dark, 0.122 - Math.abs(i - 2.5) * 0.009, 0.0065, [x, 0.047, -0.01], { rot: [0, Math.PI / 2, 0], seg: 20, scale: [1.08, 1, 1] });
  }
  b.at([0.155, 0.085, 0.09], 0.5, () => {
    b.ball('fabric', fur, 0.07, [0, 0, 0], { scale: [1.02, 0.84, 0.95], seg: 18 });
    b.ball('fabric', pale, 0.03, [0, -0.018, 0.052], { scale: [1.15, 0.72, 0.8], seg: 12 });
    b.ball('fabric', '#a5564a', 0.007, [0, -0.004, 0.077], { seg: 6 });
    for (const s of [-1, 1]) {
      b.cyl('fabric', fur, [0.002, 0.024, 0.046], [s * 0.041, 0.062, -0.002], { seg: 8, rot: [0, 0, -s * 0.28] });
      b.tube('iron', '#3a2015', [[s * 0.016, 0.012, 0.064], [s * 0.028, 0.006, 0.062], [s * 0.04, 0.012, 0.054]], 0.0022, { steps: 6, seg: 4 });
    }
  });
  b.tube('fabric', fur, [[-0.18, 0.04, 0.02], [-0.16, 0.035, 0.14], [-0.02, 0.035, 0.19], [0.11, 0.035, 0.18]], 0.027, { steps: 18, seg: 10 });
  b.ball('fabric', dark, 0.029, [0.115, 0.035, 0.18], { seg: 10 });
  b.ball('fabric', pale, 0.027, [0.09, 0.03, 0.15], { scale: [1.5, 0.75, 0.9], seg: 10 });
}

export function rug(b: Batch, w: number, d: number) {
  b.box('fabric', '#cdb48a', [w + 0.1, 0.006, d - 0.03], [0, 0.004, 0], { bevel: 0 });
  b.geo('rug', '#ffffff', new THREE.PlaneGeometry(w, d), [0, 0.0085, 0], { rot: [-Math.PI / 2, 0, 0], keepUv: true, vary: 0 });
}
