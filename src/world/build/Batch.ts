import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded } from './random';

export type MatKey =
  | 'wood' | 'plaster' | 'brick' | 'stone' | 'cobble' | 'slate' | 'glaze' | 'fabric' | 'leather'
  | 'brass' | 'iron' | 'ceramic' | 'paper' | 'leaf' | 'shade' | 'bulb' | 'clearGlass' | 'stained'
  | 'far' | 'farGlow' | 'rug';

export type Vec3 = [number, number, number];

export interface PartOptions {
  /** euler rotation in radians */
  rot?: Vec3;
  scale?: Vec3;
  /** axis (0,1,2) the grain runs along; defaults to the longest side */
  grain?: 0 | 1 | 2;
  bevel?: number;
  seg?: number;
  /** keep the geometry's own uvs instead of projecting world-scale ones */
  keepUv?: boolean;
  /** 0..1 random brightness variation */
  vary?: number;
}

interface Bucket { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[]; count: number }

const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const tmpC = new THREE.Color();

/**
 * Collects many small parts and merges them into one geometry per material.
 * Furniture builders draw into a Batch, so a room with a thousand parts still costs
 * roughly one draw call per material.
 */
export class Batch {
  private buckets = new Map<MatKey, Bucket>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  readonly rnd: () => number;

  constructor(seed = 7) {
    this.rnd = seeded(seed);
  }

  /** Run `fn` with a local origin moved to `pos` and turned by `rotY`. */
  at(pos: Vec3, rotY: number, fn: () => void, rotX = 0, rotZ = 0, scale = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')),
      new THREE.Vector3(scale, scale, scale),
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
  }

  geo(mat: MatKey, color: string, g: THREE.BufferGeometry, pos: Vec3 = [0, 0, 0], o: PartOptions = {}) {
    let b = this.buckets.get(mat);
    if (!b) this.buckets.set(mat, (b = { pos: [], nor: [], uv: [], col: [], idx: [], count: 0 }));
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const U = g.attributes.uv;
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
    const grain = o.grain ?? (size.indexOf(Math.max(...size)) as 0 | 1 | 2);
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      new THREE.Vector3(...(o.scale ?? [1, 1, 1])),
    );
    const m = this.stack[this.stack.length - 1].clone().multiply(local);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const ou = this.rnd() * 7;
    const ov = this.rnd() * 7;
    const shade = 1 + (this.rnd() - 0.5) * 2 * (o.vary ?? 0.06);
    tmpC.set(color).multiplyScalar(shade);
    const p: number[] = [0, 0, 0];
    for (let i = 0; i < P.count; i++) {
      p[0] = P.getX(i); p[1] = P.getY(i); p[2] = P.getZ(i);
      tmpN.set(N.getX(i), N.getY(i), N.getZ(i));
      if (o.keepUv && U) b.uv.push(U.getX(i), U.getY(i));
      else {
        const ax = Math.abs(tmpN.x), ay = Math.abs(tmpN.y), az = Math.abs(tmpN.z);
        const n = ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
        const a = n === 0 ? 1 : 0;
        const c = n === 2 ? 1 : 2;
        const along = grain === c ? c : a;
        const across = grain === c ? a : c;
        b.uv.push(p[along] + ou, p[across] + ov);
      }
      tmpV.set(p[0], p[1], p[2]).applyMatrix4(m);
      tmpN.applyMatrix3(nm).normalize();
      b.pos.push(tmpV.x, tmpV.y, tmpV.z);
      b.nor.push(tmpN.x, tmpN.y, tmpN.z);
      b.col.push(tmpC.r, tmpC.g, tmpC.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) b.idx.push(g.index.getX(i) + b.count);
    else for (let i = 0; i < P.count; i++) b.idx.push(i + b.count);
    b.count += P.count;
    g.dispose();
  }

  box(mat: MatKey, color: string, [w, h, d]: Vec3, pos: Vec3 = [0, 0, 0], o: PartOptions = {}) {
    const bevel = Math.min(o.bevel ?? 0.008, Math.min(w, h, d) * 0.49);
    const g = bevel > 0.001
      ? new RoundedBoxGeometry(w, h, d, o.seg ?? 1, bevel)
      : new THREE.BoxGeometry(w, h, d);
    this.geo(mat, color, g, pos, o);
  }

  cyl(mat: MatKey, color: string, [rt, rb, h]: Vec3, pos: Vec3 = [0, 0, 0], o: PartOptions = {}) {
    this.geo(mat, color, new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 12), pos, { grain: 1, ...o });
  }

  ball(mat: MatKey, color: string, r: number, pos: Vec3, o: PartOptions = {}) {
    const s = o.seg ?? 12;
    this.geo(mat, color, new THREE.SphereGeometry(r, s, Math.max(6, Math.round(s * 0.7))), pos, o);
  }

  lathe(mat: MatKey, color: string, pts: [number, number][], pos: Vec3 = [0, 0, 0], o: PartOptions = {}) {
    // a solid listed from the top down would come out inside out
    const first = pts[0], end = pts[pts.length - 1];
    if (first[0] === 0 && end[0] === 0 && first[1] > end[1]) pts = [...pts].reverse();
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), o.seg ?? 20);
    this.geo(mat, color, g, pos, { grain: 1, ...o });
  }

  tube(mat: MatKey, color: string, pts: Vec3[], r: number, o: PartOptions & { closed?: boolean; steps?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), o.closed);
    this.geo(mat, color, new THREE.TubeGeometry(curve, o.steps ?? pts.length * 5, r, o.seg ?? 6, o.closed), [0, 0, 0], o);
  }

  torus(mat: MatKey, color: string, r: number, t: number, pos: Vec3, o: PartOptions = {}) {
    this.geo(mat, color, new THREE.TorusGeometry(r, t, 8, o.seg ?? 24), pos, o);
  }

  build(): Map<MatKey, THREE.BufferGeometry> {
    const out = new Map<MatKey, THREE.BufferGeometry>();
    for (const [key, b] of this.buckets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      g.computeBoundingSphere();
      out.set(key, g);
    }
    return out;
  }
}
