import * as THREE from 'three';
import { litByLamps } from '../world/lampVolume';

const mat = (color: string, roughness = 0.9, metalness = 0) => litByLamps(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
/** Measurements of a head at rest, facing +z, in metres. */
export interface HeadShape { eye: THREE.Vector3; ear: number; top: number; wide: number; front: number; back: number; neck: THREE.Vector3 }

/** Wool ribs: a surface that swells and dips around its middle. */
function knit(g: THREE.BufferGeometry, ribs: number, depth: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * ribs) * depth; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}

export function makeGlasses(id: string, h: HeadShape) {
  const g = new THREE.Group(), frame = mat(id === 'round' ? '#b98f45' : '#1c1613', id === 'round' ? 0.3 : 0.45, id === 'round' ? 0.8 : 0);
  const glass = new THREE.MeshStandardMaterial({ color: '#dfe9ea', roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false });
  const x = Math.abs(h.eye.x), z = h.front + 0.004, r = id === 'round' ? 0.0225 : 0.025, t = id === 'round' ? 0.0012 : 0.0021;
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, id === 'round' ? 36 : 4), frame), lens = new THREE.Mesh(new THREE.CircleGeometry(r, id === 'round' ? 36 : 4), glass);
    for (const m of [rim, lens]) { if (id === 'square') { m.geometry.rotateZ(Math.PI / 4); m.scale.set(1.18, 0.92, 1); } m.position.set(s * x, h.eye.y - 0.004, z); m.rotation.y = s * 0.12; g.add(m); }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(t, t, 1, 6), frame), a = new THREE.Vector3(s * (x + r * 0.98), h.eye.y, z - 0.003), b = new THREE.Vector3(s * h.ear, h.eye.y - 0.002, h.eye.z - 0.085);
    arm.position.copy(a).lerp(b, 0.5); arm.scale.y = a.distanceTo(b); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); g.add(arm);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.006, x - r + 0.002), t, 6, 16, Math.PI), frame); bridge.scale.y = 0.5; bridge.position.set(0, h.eye.y - 0.001, z); g.add(bridge);
  return g;
}

export function makeHat(id: string, h: HeadShape) {
  const g = new THREE.Group(), mid = (h.front + h.back) / 2 - 0.004, deep = (h.front - h.back) / 2;
  if (id === 'headphones') {
    const dark = mat('#2a2522', 0.5), pad = mat('#6b3f2a', 0.7), R = h.wide + 0.006, H = h.top - h.eye.y + 0.012;
    const band = new THREE.Mesh(new THREE.TorusGeometry(R, 0.007, 8, 40, Math.PI), dark); band.scale.set(1, H / R, 1.6); band.position.set(0, h.eye.y - 0.005, h.eye.z - 0.075); g.add(band);
    for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.037, 0.026, 28), dark), soft = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.011, 10, 28), pad); cup.rotation.z = Math.PI / 2; cup.position.set(s * (R + 0.012), h.eye.y - 0.018, h.eye.z - 0.075); soft.rotation.y = Math.PI / 2; soft.position.set(s * (R - 0.004), h.eye.y - 0.018, h.eye.z - 0.075); g.add(cup, soft); }
    return g;
  }
  const rx = h.wide + 0.005, rz = deep + 0.008, low = h.eye.y + 0.038, tall = h.top - low + 0.021;
  if (id === 'beanie') {
    // one turned outline: a soft folded cuff, then a dome that leans in as it rises
    const wool = mat('#4c4a45', 1), line: [number, number][] = [[0.97, -0.004], [1.035, 0.0], [1.06, 0.012], [1.06, 0.036], [1.03, 0.046], [1.0, 0.044]];
    for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; line.push([Math.max(0.001, Math.cos(a) ** 0.82), 0.044 + Math.sin(a) * (tall - 0.044)]); }
    const cap = new THREE.Mesh(knit(new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y)), 160), 40, 0.013), wool); wool.side = THREE.DoubleSide;
    cap.scale.set(rx, 1, rz); cap.position.set(0, low, mid); cap.rotation.x = -0.1; g.add(cap); return g;
  }
  const felt = mat('#39415a', 1);
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 24), felt), p = disc.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? p.getY(i) : p.getY(i) * 0.55 + (p.getX(i) > 0 ? -p.getX(i) * 0.5 : 0));
  disc.geometry.computeVertexNormals(); disc.scale.set(rx * 1.24, 0.046, rz * 1.12); disc.position.set(0.02, h.top - 0.03, mid - 0.012); disc.rotation.set(-0.2, 0, -0.2);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.014, 8), felt); stalk.position.set(0.028, h.top + 0.02, mid - 0.02);
  g.add(disc, stalk); return g;
}

export function makeScarf(h: HeadShape) {
  const g = new THREE.Group(), wool = mat('#a5977c', 1);
  // three loose turns, each a little wider and lower at the front
  for (const [r, y, t, tilt, spin] of [[0.069, 0.034, 0.019, 0.1, 0], [0.079, 0.012, 0.022, 0.24, 1.3], [0.085, -0.01, 0.021, 0.36, 2.4]]) {
    const ring = new THREE.TorusGeometry(r, t, 18, 96), p = ring.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), q = p.getY(i), a = Math.atan2(q, x), rr = Math.hypot(x, q), b = Math.atan2(p.getZ(i), rr - r);
      const fold = 1 + Math.sin(b * 5 + a * 2 + spin) * 0.07 + Math.sin(a * 4 + spin) * 0.08, k = r + (rr - r) * fold;
      p.setXYZ(i, Math.cos(a) * k, Math.sin(a) * k * 0.96, p.getZ(i) * fold);
    }
    ring.computeVertexNormals(); const m = new THREE.Mesh(ring, wool); m.rotation.x = Math.PI / 2 + tilt; m.position.set(h.neck.x, h.neck.y + 0.012 + y, h.neck.z + 0.016 + tilt * 0.03); g.add(m);
  }
  return g;
}
export const drape = (g: THREE.Object3D) => { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; o.frustumCulled = false; } }); return g; };
