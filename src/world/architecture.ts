import * as THREE from 'three';
import type { Batch } from './build/Batch';
import { paint } from '../config/brand';
import { dais, daisOpening, doorway, northWindows, room, roofSlope, southWindows, trussX, type Opening } from './plan';

const WALL_IN = 0.12, WALL_OUT = 0.23;
export const wallThickness = WALL_IN + WALL_OUT;
const roofAngle = Math.atan(roofSlope);
const slopeLen = Math.hypot(room.z1, room.ridge - room.eave);

/** Outline of an arched opening, starting bottom-left, relative to its centre and sill. */
function traceOpening(p: THREE.Path, o: Opening, inset = 0) {
  const hw = o.w / 2 - inset, spring = o.sill + o.h - o.rise;
  p.moveTo(o.x - hw, o.sill + inset);
  p.lineTo(o.x - hw, spring);
  for (let i = 1; i <= 20; i++) {
    const a = Math.PI - (i / 20) * Math.PI;
    p.lineTo(o.x + Math.cos(a) * hw, spring + Math.sin(a) * (o.rise - inset));
  }
  p.lineTo(o.x + hw, o.sill + inset);
  p.closePath();
}

function wallGeometry(openings: Opening[], depth: number) {
  const s = new THREE.Shape();
  const door = openings.find((o) => o.sill === 0);
  s.moveTo(room.x0, 0);
  if (door) {
    const hw = door.w / 2, spring = door.h - door.rise;
    s.lineTo(door.x - hw, 0); s.lineTo(door.x - hw, spring);
    for (let i = 1; i <= 20; i++) { const a = Math.PI - (i / 20) * Math.PI; s.lineTo(door.x + Math.cos(a) * hw, spring + Math.sin(a) * door.rise); }
    s.lineTo(door.x + hw, 0);
  }
  s.lineTo(room.x1, 0); s.lineTo(room.x1, room.eave + 0.05); s.lineTo(room.x0, room.eave + 0.05); s.closePath();
  for (const o of openings) if (o.sill > 0) { const h = new THREE.Path(); traceOpening(h, o); s.holes.push(h); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

const glassTones = ['#d98a2b', '#77833a', '#93303a', '#77833a', '#d98a2b'];

/** Frame, glazing bars, coloured fanlight and sill. Local z = 0 is the middle of the wall. */
function windowJoinery(b: Batch, o: Opening, inside: 1 | -1) {
  const col = paint.oliveDeep, spring = o.sill + o.h - o.rise, hw = o.w / 2;
  const ring = new THREE.Shape(); traceOpening(ring, o);
  const hole = new THREE.Path(); traceOpening(hole, o, 0.065); ring.holes.push(hole);
  b.geo('wood', col, new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false }), [0, 0, -0.05]);
  // transom
  b.box('wood', col, [o.w - 0.08, 0.06, 0.09], [o.x, spring, 0]);
  if (o.sill > 0) {
    const h = o.h - o.rise;
    for (const f of [-1 / 6, 1 / 6]) b.box('wood', col, [0.045, h, 0.07], [o.x + f * o.w * 1.02, o.sill + h / 2, 0], { grain: 1 });
    b.box('wood', col, [o.w - 0.1, 0.026, 0.05], [o.x, o.sill + h * 0.62, 0]);
    b.box('wood', paint.walnut, [o.w + 0.2, 0.05, 0.3], [o.x, o.sill - 0.01, inside * 0.15], { bevel: 0.014, seg: 2 });
    b.box('stone', paint.stone, [o.w + 0.2, 0.08, 0.26], [o.x, o.sill - 0.03, -inside * 0.16]);
  }
  // fanlight: wedges of coloured glass around a half-moon
  const n = 5, inner = 0.34, R = hw - 0.06, rise = o.rise - 0.06;
  for (let i = 0; i < n; i++) {
    const a0 = (Math.PI * i) / n, a1 = (Math.PI * (i + 1)) / n;
    const s = new THREE.Shape();
    for (let k = 0; k <= 6; k++) { const a = a0 + ((a1 - a0) * k) / 6; const p = [Math.cos(a) * R, Math.sin(a) * rise] as const; if (k) s.lineTo(...p); else s.moveTo(...p); }
    for (let k = 6; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / 6; s.lineTo(Math.cos(a) * R * inner, Math.sin(a) * rise * inner); }
    b.geo('stained', glassTones[i], new THREE.ShapeGeometry(s), [o.x, spring + 0.02, 0], { vary: 0.1 });
    if (i) b.tube('wood', col, [[o.x + Math.cos(a0) * R * inner, spring + Math.sin(a0) * rise * inner, 0], [o.x + Math.cos(a0) * R, spring + Math.sin(a0) * rise, 0]], 0.014, { steps: 1, seg: 6 });
  }
  const moon = new THREE.Shape();
  for (let k = 0; k <= 14; k++) { const a = (Math.PI * k) / 14; if (k) moon.lineTo(Math.cos(a) * R * inner, Math.sin(a) * rise * inner); else moon.moveTo(R * inner, 0); }
  b.geo('stained', '#ffe3ae', new THREE.ShapeGeometry(moon), [o.x, spring + 0.02, 0]);
  b.tube('wood', col, Array.from({ length: 9 }, (_, k) => [o.x + Math.cos((Math.PI * k) / 8) * R * inner, spring + Math.sin((Math.PI * k) / 8) * rise * inner, 0] as [number, number, number]), 0.014, { steps: 18 });
}

function gable(b: Batch, side: 1 | -1) {
  const R = 0.72, cy = 4.95;
  const make = (depth: number) => {
    const s = new THREE.Shape();
    const ext = 0.35;
    s.moveTo(room.z0 - ext, 0); s.lineTo(room.z1 + ext, 0); s.lineTo(room.z1 + ext, room.eave - ext * roofSlope);
    s.lineTo(0, room.ridge); s.lineTo(room.z0 - ext, room.eave - ext * roofSlope); s.closePath();
    const h = new THREE.Path(); h.absarc(0, cy, R, 0, Math.PI * 2, true); s.holes.push(h);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 28 });
  };
  b.at([side * room.x1, 0, 0], (side * Math.PI) / 2, () => {
    b.geo('plaster', paint.plaster, make(WALL_IN), [0, 0, 0], { vary: 0 });
    b.geo('brick', '#86594a', make(WALL_OUT), [0, 0, WALL_IN], { vary: 0 });
    b.torus('wood', paint.oliveDeep, R - 0.02, 0.05, [0, cy, 0.06], { seg: 48 });
    for (let i = 0; i < 10; i++) {
      const a0 = (Math.PI * 2 * i) / 10, a1 = a0 + Math.PI / 5;
      const s = new THREE.Shape();
      for (let k = 0; k <= 5; k++) { const a = a0 + ((a1 - a0) * k) / 5; if (k) s.lineTo(Math.cos(a) * R, Math.sin(a) * R); else s.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
      for (let k = 5; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / 5; s.lineTo(Math.cos(a) * 0.22, Math.sin(a) * 0.22); }
      b.geo('stained', glassTones[i % 5], new THREE.ShapeGeometry(s), [0, cy, 0.06], { vary: 0.12 });
      b.tube('wood', paint.oliveDeep, [[Math.cos(a0) * 0.22, cy + Math.sin(a0) * 0.22, 0.06], [Math.cos(a0) * R, cy + Math.sin(a0) * R, 0.06]], 0.014, { steps: 1 });
    }
    b.geo('stained', '#ffe3ae', new THREE.CircleGeometry(0.22, 24), [0, cy, 0.06]);
    b.torus('wood', paint.oliveDeep, 0.22, 0.016, [0, cy, 0.06], { seg: 30 });
  });
}

/** Herringbone oak, laid plank by plank and trimmed to the room. */
function herringbone(b: Batch) {
  const w = 0.115, n = 5, gap = 0.0016, c = Math.SQRT1_2;
  b.box('wood', '#3a2416', [room.x1 - room.x0, 0.02, room.z1 - room.z0], [0, -0.016, 0], { bevel: 0, vary: 0 });
  type P = [number, number];
  const clip = (poly: P[], axis: 0 | 1, lim: number, sign: 1 | -1) => {
    const out: P[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], d = poly[(i + 1) % poly.length];
      const ia = (a[axis] - lim) * sign <= 0, id = (d[axis] - lim) * sign <= 0;
      if (ia) out.push(a);
      if (ia !== id) { const t = (lim - a[axis]) / (d[axis] - a[axis]); out.push([a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]); }
    }
    return out;
  };
  const tones = ['#a8743f', '#9c6837', '#b38049', '#93602f', '#a87848', '#8a5a32'];
  const plank = (u: number, v: number, lu: number, lv: number) => {
    const corners: P[] = [[u + gap, v + gap], [u + lu - gap, v + gap], [u + lu - gap, v + lv - gap], [u + gap, v + lv - gap]];
    let poly = corners.map(([p, q]) => [(p - q) * c, (p + q) * c] as P);
    poly = clip(clip(clip(clip(poly, 0, room.x0, -1), 0, room.x1, 1), 1, room.z0, -1), 1, room.z1, 1);
    if (poly.length < 3) return;
    const along = lu > lv ? [c, c] : [-c, c];
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const ou = b.rnd() * 9, ov = b.rnd() * 9;
    for (const [x, z] of poly) {
      pos.push(x, 0, z); nor.push(0, 1, 0);
      uv.push(x * along[0] + z * along[1] + ou, x * along[1] - z * along[0] + ov);
    }
    for (let i = 1; i < poly.length - 1; i++) idx.push(0, i + 1, i);
    // keep the winding facing up whichever way the polygon ran
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    b.geo('wood', tones[Math.floor(b.rnd() * 6)], g, [0, 0, 0], { keepUv: true, vary: 0.12 });
  };
  const span = Math.ceil((room.x1 - room.x0 + room.z1 - room.z0) / w / 1.2);
  for (let r = -span; r <= span; r++) for (let m = -12; m <= 12; m++) {
    const u = (r + 2 * n * m) * w;
    plank(u, r * w, n * w, w); // lies along u
    plank(r * w, (r - 2 * n + 1 + 2 * n * m) * w, w, n * w); // lies along v
  }
}

function wainscot(b: Batch, x0: number, x1: number, z: number, face: 1 | -1, h: number) {
  const len = x1 - x0, n = Math.max(1, Math.round(len / 0.52)), w = len / n;
  b.box('wood', paint.olive, [len, h, 0.03], [(x0 + x1) / 2, h / 2, z + face * 0.015], { bevel: 0, grain: 1 });
  for (let i = 0; i < n; i++) b.box('wood', paint.oliveDeep, [w - 0.13, h - 0.27, 0.02], [x0 + w * (i + 0.5), h / 2 + 0.02, z + face * 0.034], { bevel: 0.009, grain: 1 });
  b.box('wood', paint.walnut, [len, 0.045, 0.06], [(x0 + x1) / 2, h, z + face * 0.03], { bevel: 0.012 });
  b.box('wood', paint.timber, [len, 0.11, 0.045], [(x0 + x1) / 2, 0.055, z + face * 0.022], { bevel: 0.008 });
}

export function buildArchitecture(b: Batch) {
  herringbone(b);

  // long walls
  b.geo('plaster', paint.plaster, wallGeometry(northWindows, WALL_IN), [0, 0, room.z0 - WALL_IN], { vary: 0 });
  b.geo('brick', '#86594a', wallGeometry(northWindows, WALL_OUT), [0, 0, room.z0 - wallThickness], { vary: 0 });
  b.geo('plaster', paint.plaster, wallGeometry([...southWindows, doorway], WALL_IN), [0, 0, room.z1], { vary: 0 });
  b.geo('brick', '#86594a', wallGeometry([...southWindows, doorway], WALL_OUT), [0, 0, room.z1 + WALL_IN], { vary: 0 });
  b.at([0, 0, room.z0 - 0.16], 0, () => northWindows.forEach((o) => windowJoinery(b, o, 1)));
  b.at([0, 0, room.z1 + 0.16], 0, () => [...southWindows, doorway].forEach((o) => windowJoinery(b, o, -1)));
  gable(b, 1); gable(b, -1);

  wainscot(b, room.x0, room.x1, room.z0, 1, 0.74);
  wainscot(b, room.x0, -doorway.w / 2 - 0.08, room.z1, -1, 0.8);
  wainscot(b, doorway.w / 2 + 0.08, room.x1, room.z1, -1, 0.8);
  b.at([room.x1, 0, 3.5], -Math.PI / 2, () => wainscot(b, -2.5, 2.5, 0, 1, 0.8));

  // roof: boards inside, slates outside
  for (const s of [1, -1] as const) {
    b.at([0, room.ridge, 0], 0, () => {
      const boards = 24, w = slopeLen / boards;
      for (let i = 0; i < boards; i++) b.box('wood', paint.boards, [room.x1 - room.x0 + 0.4, 0.03, w - 0.004], [0, 0.015, s * w * (i + 0.5)], { bevel: 0.004, vary: 0.16 });
      const out = slopeLen + 1.12;
      b.box('slate', '#59636b', [room.x1 - room.x0 + 1.3, 0.09, out], [0, 0.12, (s * out) / 2], { bevel: 0, grain: 0 });
      b.box('wood', paint.timber, [room.x1 - room.x0 + 1.3, 0.16, 0.05], [0, 0.07, s * (out + 0.01)], { bevel: 0.01 });
      for (let i = 0; i < 19; i++) b.box('wood', paint.timber, [0.09, 0.12, 1.05], [-9 + i, 0.01, s * (slopeLen + 0.62)], { bevel: 0.01 });
      for (const f of [0.36, 0.7]) b.box('wood', paint.timber, [room.x1 - room.x0, 0.15, 0.13], [0, -0.07, s * slopeLen * f]);
      for (const x of trussX) b.box('wood', paint.timber, [0.16, 0.2, slopeLen], [x, -0.16, (s * slopeLen) / 2]);
    }, s * roofAngle);
  }
  b.box('wood', paint.timber, [room.x1 - room.x0, 0.24, 0.16], [0, room.ridge - 0.16, 0]);
  b.cyl('slate', '#4a5259', [0.12, 0.12, room.x1 - room.x0 + 1.3], [0, room.ridge + 0.17, 0], { rot: [0, 0, Math.PI / 2], seg: 10 });

  for (const x of trussX) {
    b.box('wood', paint.timber, [0.18, 0.24, room.z1 - room.z0], [x, room.eave - 0.1, 0]);
    b.box('wood', paint.timber, [0.15, room.ridge - room.eave - 0.2, 0.17], [x, (room.ridge + room.eave) / 2, 0]);
    for (const s of [-1, 1]) {
      b.box('wood', paint.timber, [0.11, 1.95, 0.13], [x, 4.55, s * 0.98], { rot: [s * -0.95, 0, 0] });
      b.box('wood', paint.timber, [0.18, room.eave, 0.16], [x, room.eave / 2, s * (room.z1 - 0.07)], { grain: 1 });
      b.box('wood', paint.timber, [0.11, 1.02, 0.12], [x, room.eave - 0.55, s * (room.z1 - 0.48)], { rot: [s * -0.78, 0, 0] });
    }
  }
  for (const s of [-1, 1]) b.box('wood', paint.timber, [room.x1 - room.x0, 0.16, 0.1], [0, room.eave - 0.02, s * (room.z1 - 0.05)]);

  // library step and platform
  const dz = dais.z1 - dais.z0, planks = 34;
  b.box('wood', paint.timber, [dais.x1 - dais.x0, dais.h - 0.03, dz], [(dais.x0 + dais.x1) / 2, (dais.h - 0.03) / 2, (dais.z0 + dais.z1) / 2], { bevel: 0 });
  for (let i = 0; i < planks; i++) b.box('wood', paint.oak, [dais.x1 - dais.x0 + 0.03, 0.03, dz / planks - 0.002], [(dais.x0 + dais.x1) / 2 - 0.015, dais.h - 0.015, dais.z0 + (dz * (i + 0.5)) / planks], { bevel: 0.003, vary: 0.16 });
  const oz = daisOpening.z1 - daisOpening.z0;
  b.box('wood', paint.walnut, [0.36, dais.stepH, oz], [dais.stepX + 0.18, dais.stepH / 2, (daisOpening.z0 + daisOpening.z1) / 2], { bevel: 0.012, seg: 2, grain: 2 });

  // threshold, coir mat
  b.box('stone', paint.stone, [1.5, 0.05, 0.5], [0, 0, room.z1 + 0.2]);
  b.box('fabric', '#8a6a3f', [1.3, 0.014, 0.75], [0, 0.007, 5.35], { bevel: 0.004 });
}

/** Glass panes below each fanlight, uv in metres, for the rain-on-glass shader. */
export function paneGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  const add = (o: Opening, z: number, n: number) => {
    const k = pos.length / 3, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, y0 = o.sill, y1 = o.sill + o.h - o.rise;
    pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    uv.push(x0, 0, x1, 0, x1, y1 - y0, x0, y1 - y0);
    for (let i = 0; i < 4; i++) nor.push(0, 0, n);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  northWindows.forEach((o) => add(o, room.z0 - 0.165, 1));
  southWindows.forEach((o) => add(o, room.z1 + 0.165, -1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** The front door leaf. Hinge at local x = 0, leaf extends to +x. */
export function buildDoor(b: Batch) {
  const w = doorway.w - 0.14, h = doorway.h - doorway.rise - 0.05, c = paint.burgundy;
  for (const x of [0.06, w - 0.06]) b.box('wood', c, [0.12, h, 0.055], [x, h / 2, 0], { grain: 1 });
  for (const [y, t] of [[0.14, 0.28], [0.95, 0.12], [h - 0.07, 0.14]] as const) b.box('wood', c, [w, t, 0.055], [w / 2, y, 0]);
  b.box('wood', paint.oxblood, [w - 0.2, 0.62, 0.03], [w / 2, 0.58, 0], { grain: 1 });
  b.box('wood', c, [w - 0.36, 0.46, 0.045], [w / 2, 0.58, 0], { grain: 1, bevel: 0.016 });
  b.box('wood', c, [0.03, h - 1, 0.04], [w / 2, (h + 1) / 2 - 0.02, 0], { grain: 1 });
  b.box('wood', c, [w - 0.2, 0.03, 0.04], [w / 2, 1.6, 0]);
  b.box('clearGlass', '#ffe9c8', [w - 0.2, h - 1.1, 0.006], [w / 2, (h + 1) / 2 - 0.02, 0], { bevel: 0 });
  for (const s of [-1, 1]) {
    b.cyl('brass', paint.brass, [0.012, 0.012, 0.3], [w - 0.07, 1.08, s * 0.065], { seg: 10 });
    for (const y of [0.95, 1.21]) b.cyl('brass', paint.brass, [0.01, 0.01, 0.05], [w - 0.07, y, s * 0.045], { rot: [Math.PI / 2, 0, 0], seg: 8 });
  }
  b.box('brass', paint.brass, [w - 0.14, 0.16, 0.004], [w / 2, 0.12, 0.03], { bevel: 0.001 });
}
