import * as THREE from 'three';
import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';

/** A folded, drooping leaf growing along +y. uv.y runs base to tip and drives the sway shader. */
function leafGeometry(len: number, width: number, droop: number, rows = 3) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)), 0.8) * 0.5;
    const a = droop * t;
    const y = len * t * Math.cos(a * 0.6), z = len * t * Math.sin(a * 0.75);
    pos.push(-w, y, z + w * 0.35, 0, y, z, w, y, z + w * 0.35);
    uv.push(0, t, 0.5, t, 1, t);
    if (i < rows) {
      const k = i * 3;
      idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Four-point leaflet for ferns, where hundreds are drawn at once. */
function leafletGeometry(len: number, width: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, width / 2, len * 0.4, 0, 0, len, len * 0.12, -width / 2, len * 0.4, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0.35, 0, 0.94, 0, 0.2, 0.98, -0.35, 0, 0.94], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 1, 0.4, 0.5, 1, 0, 0.4], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export function pot(b: Batch, r: number, h: number, color: string) {
  b.lathe('ceramic', color, [[0, 0], [r * 0.68, 0], [r * 0.74, 0.012], [r * 0.95, h * 0.82], [r * 1.03, h * 0.84], [r * 1.03, h], [r * 0.92, h], [r * 0.88, h * 0.86], [0, h * 0.86]], [0, 0, 0], { seg: 24 });
  b.cyl('stone', '#3a2a1e', [r * 0.88, r * 0.88, 0.01], [0, h * 0.87, 0], { seg: 18 });
}

const greens = [paint.leaf, paint.leafDark, '#5f7a3f', '#465f30'];

/** Tall broad-leaved plant for corners. */
export function rubberPlant(height = 1.7, potColor: string = paint.terracotta): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.24, h: 1.2 }],
    build(b) {
      pot(b, 0.22, 0.36, potColor);
      for (let s = 0; s < 4; s++) {
        const a = s * 1.7, lean = 0.12 + s * 0.05, H = height * (1 - s * 0.14);
        const top: Vec3 = [Math.cos(a) * lean * 1.6, H, Math.sin(a) * lean * 1.6];
        b.tube('wood', '#5d4a30', [[Math.cos(a) * 0.04, 0.3, Math.sin(a) * 0.04], [Math.cos(a) * lean * 0.6, H * 0.6, Math.sin(a) * lean * 0.6], top], 0.011, { steps: 8, seg: 6 });
        const n = 13;
        for (let i = 0; i < n; i++) {
          const t = 0.28 + (i / n) * 0.72;
          const yaw = i * 2.39 + s;
          const len = 0.3 * (1.12 - t * 0.35) * (0.85 + b.rnd() * 0.3);
          b.at([top[0] * t * t, 0.3 + (H - 0.3) * t, top[2] * t * t], yaw, () => {
            b.geo('leaf', greens[(i + s) % 4], leafGeometry(len, len * 0.5, 1.1), [0, 0, 0.01], { rot: [1.05 - t * 0.55, 0, 0], keepUv: true, vary: 0.18 });
          });
        }
      }
    },
  };
}

export function fern(b: Batch, size = 0.45, fronds = 18) {
  for (let i = 0; i < fronds; i++) {
    const L = size * (0.7 + b.rnd() * 0.5), up = 0.35 + b.rnd() * 0.75;
    b.at([0, 0, 0], i * 2.399, () => {
      for (let k = 1; k < 11; k++) {
        const t = k / 11;
        const z = L * t, y = L * (up * t - 1.15 * up * t * t * 0.95 - t * t * 0.22);
        const w = 0.085 * Math.sin(Math.PI * (t * 0.85 + 0.12)) * (size / 0.45);
        for (const s of [-1, 1]) b.geo('leaf', greens[(i + 2) % 4], leafletGeometry(w * 1.55, w * 0.56), [0, y, z], { rot: [1.35, 0, -s * 1.15], keepUv: true, vary: 0.15 });
      }
    });
  }
}

export function pottedFern(scale = 1, color: string = paint.oliveDeep): Piece {
  return {
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.2, h: 0.6 }],
    build(b) {
      // on a turned stand
      b.cyl('wood', paint.walnut, [0.17, 0.17, 0.025], [0, 0.42, 0], { seg: 22 });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094;
        b.cyl('wood', paint.walnut, [0.013, 0.011, 0.44], [Math.cos(a) * 0.13, 0.21, Math.sin(a) * 0.13], { rot: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12], seg: 8 });
      }
      b.at([0, 0.43, 0], 0, () => {
        pot(b, 0.15, 0.2, color);
        b.at([0, 0.18, 0], 0, () => fern(b, 0.44 * scale, 20));
      });
    },
  };
}

/** Vine spilling from a pot; used on shelves, sills and beams. */
export function trailing(b: Batch, strands: number, drop: number, reach = 0.16) {
  for (let s = 0; s < strands; s++) {
    const a = (s / strands) * Math.PI * 2 + b.rnd(), L = drop * (0.45 + b.rnd() * 0.65);
    const pts: Vec3[] = [[0, 0.02, 0], [Math.cos(a) * reach * 0.8, 0.05, Math.sin(a) * reach * 0.8], [Math.cos(a) * reach, -L * 0.4, Math.sin(a) * reach], [Math.cos(a + 0.2) * reach * 1.1, -L, Math.sin(a + 0.2) * reach * 1.1]];
    b.tube('leaf', '#5b6b38', pts, 0.003, { steps: 10, seg: 4 });
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const n = Math.max(4, Math.round(L * 13));
    for (let i = 0; i < n; i++) {
      const p = curve.getPoint(0.15 + (i / n) * 0.85);
      b.at([p.x, p.y, p.z], a + (i % 2 ? 1 : -1) * 0.8 + Math.PI / 2, () => {
        b.geo('leaf', greens[(i + s) % 4], leafGeometry(0.088, 0.07, 0.8, 2), [0, 0, 0], { rot: [2.0, 0, 0], keepUv: true, vary: 0.2 });
      });
    }
  }
}

export function hangingBasket(b: Batch, pos: Vec3, cord: number) {
  b.at(pos, b.rnd() * 6, () => {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      b.tube('wood', '#c4a574', [[Math.cos(a) * 0.14, 0.16, Math.sin(a) * 0.14], [0, 0.6, 0]], 0.004, { steps: 2, seg: 4 });
    }
    b.cyl('wood', '#c4a574', [0.004, 0.004, cord - 0.6], [0, 0.6 + (cord - 0.6) / 2, 0], { seg: 4 });
    pot(b, 0.15, 0.17, '#b98b5e');
    b.at([0, 0.15, 0], 0, () => { trailing(b, 11, 0.95, 0.18); fern(b, 0.26, 9); });
  });
}
