import type { Batch, Vec3 } from '../build/Batch';
import { paint } from '../../config/brand';
import type { Piece } from './types';

function legs(b: Batch, color: string, w: number, d: number, h: number, splay = 0.05, r = 0.017) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cyl('wood', color, [r * 1.25, r * 0.8, h], [sx * (w + splay / 2), h / 2, sz * (d + splay / 2)], {
      rot: [-sz * splay * 1.4, 0, sx * splay * 1.4], seg: 8,
    });
  }
}

/** Hoop-backed café chair with a fan of spindles, echoing the windows. */
export function chair(cushion: string = paint.terracotta, wood: string = paint.walnut): Piece {
  return {
    seats: [{ x: 0, z: 0.02, h: 0.47, kind: 'chair' }],
    colliders: [{ type: 'box', x: 0, z: 0, w: 0.44, d: 0.44, h: 0.9 }],
    build(b) {
      legs(b, wood, 0.165, 0.16, 0.44);
      for (const s of [-1, 1]) b.cyl('wood', wood, [0.008, 0.008, 0.34], [s * 0.18, 0.2, 0], { rot: [Math.PI / 2, 0, 0], seg: 6 });
      b.cyl('wood', wood, [0.008, 0.008, 0.36], [0, 0.2, 0], { rot: [0, 0, Math.PI / 2], seg: 6 });
      b.box('wood', wood, [0.44, 0.032, 0.43], [0, 0.44, 0], { bevel: 0.014, seg: 2 });
      b.box('fabric', cushion, [0.39, 0.045, 0.37], [0, 0.472, 0.015], { bevel: 0.021, seg: 3 });
      const hoop: Vec3[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * (i / 10);
        const y = Math.sin(a);
        hoop.push([Math.cos(a) * 0.195, 0.45 + Math.pow(y, 0.7) * 0.43, -0.185 - y * 0.085]);
      }
      b.tube('wood', wood, hoop, 0.0145, { steps: 28, seg: 8 });
      for (let i = 1; i < 6; i++) {
        const a = Math.PI * (i / 6);
        const y = Math.pow(Math.sin(a), 0.7);
        b.tube('wood', wood, [
          [Math.cos(a) * 0.05, 0.45, -0.19],
          [Math.cos(a) * 0.12, 0.45 + y * 0.24, -0.23],
          [Math.cos(a) * 0.19, 0.45 + y * 0.42, -0.185 - Math.sin(a) * 0.085],
        ], 0.0065, { steps: 6, seg: 5 });
      }
    },
  };
}

export function stool(): Piece {
  return {
    seats: [{ x: 0, z: 0, h: 0.74, kind: 'stool' }],
    colliders: [{ type: 'circle', x: 0, z: 0, r: 0.2, h: 0.74 }],
    build(b) {
      legs(b, paint.iron, 0.12, 0.12, 0.7, 0.09, 0.012);
      b.torus('brass', paint.brass, 0.185, 0.009, [0, 0.27, 0], { rot: [Math.PI / 2, 0, 0] });
      b.cyl('wood', paint.walnut, [0.175, 0.165, 0.035], [0, 0.7, 0], { seg: 24 });
      b.lathe('leather', paint.oxblood, [[0, 0.055], [0.12, 0.052], [0.16, 0.035], [0.17, 0.012], [0.165, 0]], [0, 0.715, 0], { seg: 24 });
    },
  };
}

function upholstered(b: Batch, width: number, color: string, pillow: string) {
  const half = width / 2;
  const seats = width > 1.2 ? 2 : 1;
  const inner = width - 0.32;
  for (const sx of [-1, 1]) for (const z of [-0.3, 0.3]) b.cyl('wood', paint.timber, [0.026, 0.016, 0.15], [sx * (half - 0.1), 0.075, z], { seg: 10 });
  b.box('fabric', color, [width - 0.06, 0.2, 0.76], [0, 0.24, 0], { bevel: 0.05, seg: 3 });
  // rolled arms
  for (const s of [-1, 1]) {
    b.box('fabric', color, [0.15, 0.34, 0.76], [s * (half - 0.08), 0.4, 0.0], { bevel: 0.06, seg: 3 });
    b.cyl('fabric', color, [0.095, 0.095, 0.77], [s * (half - 0.07), 0.57, 0], { rot: [Math.PI / 2, 0, 0], seg: 18 });
    b.cyl('wood', paint.walnut, [0.05, 0.05, 0.012], [s * (half - 0.07), 0.57, 0.388], { rot: [Math.PI / 2, 0, 0], seg: 18 });
  }
  b.box('fabric', color, [width - 0.1, 0.62, 0.2], [0, 0.6, -0.31], { bevel: 0.09, seg: 4, rot: [-0.13, 0, 0] });
  for (let i = 0; i < seats; i++) {
    const w = inner / seats;
    const x = (i - (seats - 1) / 2) * w;
    b.box('fabric', color, [w - 0.015, 0.14, 0.6], [x, 0.385, 0.075], { bevel: 0.055, seg: 4 });
    b.box('fabric', color, [w - 0.03, 0.42, 0.15], [x, 0.63, -0.2], { bevel: 0.065, seg: 4, rot: [-0.17, 0, 0] });
  }
  b.box('fabric', pillow, [0.36, 0.34, 0.12], [-inner / 2 + 0.17, 0.6, -0.07], { bevel: 0.058, seg: 4, rot: [-0.3, 0.35, 0.12] });
}

export function armchair(color: string = paint.olive, pillow: string = paint.ochre): Piece {
  return {
    seats: [{ x: 0, z: 0.1, h: 0.45, kind: 'armchair' }],
    colliders: [{ type: 'box', x: 0, z: 0, w: 0.86, d: 0.8, h: 0.9 }],
    build: (b) => upholstered(b, 0.88, color, pillow),
  };
}

export function sofa(): Piece {
  return {
    seats: [{ x: -0.42, z: 0.1, h: 0.45, kind: 'armchair' }, { x: 0.42, z: 0.1, h: 0.45, kind: 'armchair' }],
    colliders: [{ type: 'box', x: 0, z: 0, w: 1.95, d: 0.8, h: 0.9 }],
    build(b) {
      upholstered(b, 2, paint.burgundy, paint.clay);
      // a throw left over the arm
      b.box('fabric', paint.cream, [0.24, 0.02, 0.5], [0.93, 0.678, 0.02], { bevel: 0.008 });
      b.box('fabric', paint.cream, [0.02, 0.36, 0.5], [1.04, 0.5, 0.02], { bevel: 0.008, rot: [0, 0, 0.05] });
      for (let i = 0; i < 14; i++) b.cyl('fabric', paint.cream, [0.004, 0.004, 0.06], [1.052, 0.3, -0.21 + i * 0.036], { seg: 4 });
    },
  };
}

/** The long upholstered bench built in under the canal windows. */
export function windowBench(length: number, seatX: number[]): Piece {
  return {
    seats: seatX.map((x) => ({ x, z: 0.08, h: 0.5, kind: 'bench' as const })),
    colliders: [{ type: 'box', x: 0, z: 0, w: length, d: 0.62, h: 0.5 }],
    build(b) {
      b.box('wood', paint.oliveDeep, [length, 0.4, 0.54], [0, 0.2, -0.03], { bevel: 0.004 });
      const panels = Math.round(length / 0.92);
      const pw = length / panels;
      for (let i = 0; i < panels; i++) {
        const x = -length / 2 + pw * (i + 0.5);
        b.box('wood', paint.olive, [pw - 0.14, 0.24, 0.02], [x, 0.21, 0.245], { bevel: 0.008 });
        b.ball('brass', paint.brass, 0.012, [x, 0.28, 0.262], { seg: 8 });
      }
      b.box('wood', paint.walnut, [length + 0.04, 0.03, 0.62], [0, 0.412, 0], { bevel: 0.01 });
      const pads = Math.round(length / 1.15);
      const cw = length / pads;
      for (let i = 0; i < pads; i++) b.box('fabric', paint.terracotta, [cw - 0.012, 0.085, 0.56], [-length / 2 + cw * (i + 0.5), 0.465, 0.02], { bevel: 0.036, seg: 3, vary: 0.05 });
      const tones = [paint.ochre, paint.olive, paint.cream, paint.burgundy, paint.clay];
      for (let i = 0; i < 9; i++) {
        const x = -length / 2 + 0.35 + (i * (length - 0.7)) / 8;
        if (seatX.some((s) => Math.abs(s - x) < 0.32)) continue;
        b.box('fabric', tones[i % tones.length], [0.4, 0.36, 0.13], [x, 0.67, -0.16], { bevel: 0.062, seg: 4, rot: [-0.32, (b.rnd() - 0.5) * 0.4, (b.rnd() - 0.5) * 0.24] });
      }
    },
  };
}
