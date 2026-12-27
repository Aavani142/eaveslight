import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { cloths, fits, hairs, skins, type Look } from '../config/avatar';
import colours from '../config/partColours.json';
import { gestures, type Gesture } from './gestures';
import type { PersonInfo } from '../config/people';
import { litByLamps } from '../world/lampVolume';
import { drape, makeGlasses, makeHat, makeScarf, type HeadShape } from './accessories';
import { dye, dyed, type Dye } from './tint';

export type ClipId = 'idle' | 'stand' | 'walk' | 'table' | 'lounge' | 'talk' | 'hold';
/** How long each is allowed to run; some recordings go on for longer than anyone wants. */
const GESTURE_SECONDS: Record<Gesture, number> = { wave: 3.2, nod: 2.2, laugh: 4, clap: 3.5, shrug: 1.8, cheer: 3.5 };
interface Moves { clips: Record<ClipId, THREE.AnimationClip>; gestures: Record<Gesture, THREE.AnimationClip>; walkSpeed: number; pelvis: number }

const base = import.meta.env.BASE_URL + 'people/';
const moves = new Map<string, Promise<Moves>>(), models = new Map<string, Promise<THREE.Group>>();
const bone = (n: string) => n.replace(/ /g, '_');

/** One packed file of movements per body type, written by scripts/people/pack.mjs. */
async function fetchClips(file: string) {
  const res = await fetch(`${base}${file}.bin`);
  if (!res.ok) throw new Error(`Movements missing: ${res.status}`);
  const buf = await res.arrayBuffer(), len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { clips: Record<string, { duration: number; speed: number; root: [number, number]; tracks: Record<string, [number, number]> }> };
  const data = new Int16Array(buf, 4 + len);
  const read = (at: number, n: number, k: number) => Float32Array.from(data.subarray(at, at + n), (v) => (v / 32767) * k);
  const times = (n: number, d: number) => Float32Array.from({ length: n }, (_, i) => (n > 1 ? (i / (n - 1)) * d : 0));
  const clips: Record<string, THREE.AnimationClip> = {}, whole = file.startsWith('moves');
  for (const [id, c] of Object.entries(head.clips)) {
    clips[id] = new THREE.AnimationClip(id, c.duration, [
      ...(whole ? [new THREE.VectorKeyframeTrack('Bip01.position', times(c.root[1], c.duration), read(c.root[0], c.root[1] * 3, 2))] : []),
      ...Object.entries(c.tracks).map(([n, [at, k]]) => new THREE.QuaternionKeyframeTrack(`${bone(n)}.quaternion`, times(k, c.duration), read(at, k * 4, 1))),
    ]);
  }
  return { clips, walkSpeed: head.clips.walk?.speed ?? 0, pelvis: whole ? read(head.clips.idle.root[0], 3, 2)[1] : 0 };
}
async function fetchMoves(body: string): Promise<Moves> {
  const [m, g] = await Promise.all([fetchClips(`moves-${body}`), fetchClips(`gestures-${body}`)]);
  return { ...m, clips: m.clips as Moves['clips'], gestures: g.clips as Moves['gestures'] };
}
const once = <T,>(m: Map<string, Promise<T>>, k: string, f: () => Promise<T>) => { let p = m.get(k); if (!p) { p = f(); p.catch(() => m.delete(k)); m.set(k, p); } return p; };

const loader = new GLTFLoader();
async function fetchModel(id: string) {
  const { scene } = await loader.loadAsync(`${base}${id}.glb`);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material as THREE.MeshStandardMaterial;
    m.envMapIntensity = 0.7;
    if (m.name === 'opacity') { m.transparent = false; m.alphaTest = 0.42; m.side = THREE.DoubleSide; m.depthWrite = true; }
    if (m.map) m.map.anisotropy = 4;
    litByLamps(m);
  });
  return scene;
}
/** Resolves to a member of staff, ready to stand in the room. */
export async function loadPerson(info: PersonInfo) {
  const [model, mv] = await Promise.all([once(models, info.id, () => fetchModel(info.id)), once(moves, info.body, () => fetchMoves(info.body))]);
  return new Person(model, mv);
}

type Part = { scene: THREE.Group; mask: THREE.Texture };
const parts = new Map<string, Promise<Part>>(), images = new THREE.TextureLoader();
/** Heads and outfits are downloaded once and shared by everyone wearing them. */
const part = (id: string) => once(parts, id, async () => {
  const [{ scene }, mask] = await Promise.all([loader.loadAsync(`${base}parts/${id}.glb`), images.loadAsync(`${base}parts/${id}.webp`)]);
  mask.flipY = false; mask.colorSpace = THREE.NoColorSpace; mask.anisotropy = 2;
  return { scene, mask };
});
export const sameParts = (a: Look, b: Look) => a.body === b.body && a.head === b.head && a.fit === b.fit;

/** Resolves to a visitor: an outfit and a head put on one skeleton, then dyed. */
export async function loadLook(look: Look) {
  const headId = `${look.body}-head-${look.head}`, fitId = `${look.body}-fit-${look.fit}`;
  const [head, fit, mv] = await Promise.all([part(headId), part(fitId), once(moves, look.body, () => fetchMoves(look.body))]);
  const model = clone(fit.scene) as THREE.Group, joints = new Map<string, THREE.Bone>();
  model.traverse((o) => { if ((o as THREE.Bone).isBone) joints.set(o.name, o as THREE.Bone); });
  const dyes = { skin: dye(), hair: dye(), strands: dye(), fitSkin: dye(), top: dye(), bottom: dye() }, none = dye();
  const own = (src: THREE.Material, mask: THREE.Texture | null, d: [Dye, Dye, Dye]) => {
    const m = (src as THREE.MeshStandardMaterial).clone(); m.envMapIntensity = 0.7; if (m.map) m.map.anisotropy = 4;
    if (m.name === 'opacity') { m.transparent = false; m.alphaTest = 0.42; m.side = THREE.DoubleSide; m.depthWrite = true; }
    return dyed(m, mask, d);
  };
  let holder: THREE.Object3D = model;
  model.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.material = own(o.material as THREE.Material, fit.mask, [dyes.fitSkin, dyes.top, dyes.bottom]); holder = o.parent!; } });
  // the head came with its own skeleton; hang it on this one, keeping its own resting shape
  const added: THREE.SkinnedMesh[] = [], rest = new Map<string, THREE.Matrix4>();
  head.scene.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const strands = (o.material as THREE.Material).name === 'opacity';
    const mesh = new THREE.SkinnedMesh(o.geometry, own(o.material as THREE.Material, strands ? null : head.mask, strands ? [none, dyes.strands, none] : [dyes.skin, dyes.hair, none]));
    mesh.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => joints.get(b.name)!), o.skeleton.boneInverses), o.bindMatrix);
    o.skeleton.bones.forEach((b, i) => rest.set(b.name, o.skeleton.boneInverses[i]));
    added.push(mesh);
  });
  for (const m of added) holder.add(m);
  model.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });

  const at = (n: string) => new THREE.Vector3().setFromMatrixPosition(rest.get(bone(`Bip01 ${n}`))!.clone().invert());
  const eye = at('REye'), shape: HeadShape = { eye: new THREE.Vector3(Math.abs(eye.x), eye.y, eye.z), neck: at('Neck'), ear: 0.07, top: 0, wide: 0, front: -1, back: 1 };
  const p = new THREE.Vector3();
  let brow = -1;
  for (const m of added) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      if (p.y > eye.y + 0.045) { shape.top = Math.max(shape.top, p.y); shape.wide = Math.max(shape.wide, Math.abs(p.x)); shape.front = Math.max(shape.front, p.z); shape.back = Math.min(shape.back, p.z); }
      if (m === added[0] && Math.abs(p.y - eye.y) < 0.012 && Math.abs(p.x) < 0.045) brow = Math.max(brow, p.z);
    }
  }
  const person = new Person(model, mv);
  /** Put something on a joint, given where it sits when the body is at rest. */
  const worn: Record<string, { id: string; o: THREE.Object3D }> = {};
  const wear = (slot: string, joint: string, id: string, make: () => THREE.Object3D) => {
    if (worn[slot]?.id === id) return;
    worn[slot]?.o.removeFromParent(); person.strip(worn[slot]?.o); delete worn[slot];
    if (!id) return;
    const o = drape(make()), j = new THREE.Group(); j.add(o);
    const m = rest.get(bone(`Bip01 ${joint}`))!; j.matrixAutoUpdate = false; j.matrix.copy(m);
    joints.get(bone(`Bip01 ${joint}`))!.add(j); worn[slot] = { id, o: j }; if (joint === 'Head') person.onHead(j);
  };
  const ref = colours as unknown as Record<string, Record<string, number[]>>, set = (d: Dye, hex: string, was?: number[]) => { d.on = hex && was ? 1 : 0; if (d.on) { d.colour.set(hex); d.was.setRGB(was![0], was![1], was![2]); } };
  person.dress = (l) => {
    const h = ref[headId], f = ref[fitId], skin = skins[l.skin].hex, hair = hairs[l.hair].hex;
    set(dyes.skin, skin, h.skin); set(dyes.hair, hair, h.hair); set(dyes.strands, hair, h.strands ?? h.hair); set(dyes.fitSkin, skin, f.skin);
    set(dyes.top, cloths[l.top].hex, f.top); set(dyes.bottom, fits[l.body].find((s) => s.id === l.fit)?.bottom ? cloths[l.bottom].hex : '', f.bottom);
    wear('glasses', 'Head', l.glasses, () => makeGlasses(l.glasses, { ...shape, front: brow + 0.008 }));
    wear('hat', 'Head', l.hat, () => makeHat(l.hat, shape));
    wear('neck', 'Neck', l.neck, () => makeScarf(shape));
  };
  person.dress(look);
  return person;
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();

/** Turn a bone by a rotation given in world space, whatever way its own axes point. */
function turnWorld(b: THREE.Object3D, q: THREE.Quaternion) {
  b.parent!.getWorldQuaternion(q2);
  b.quaternion.premultiply(q3.copy(q2).invert().multiply(q).multiply(q2));
  b.updateWorldMatrix(false, true);
}

/** A jointed person playing recorded movements, with looking and reaching layered on top. */
export class Person {
  readonly root = new THREE.Group();
  readonly walkSpeed: number;
  private mixer: THREE.AnimationMixer;
  private actions: Record<ClipId, THREE.AnimationAction>;
  private signs: Record<Gesture, THREE.AnimationAction>;
  private sign: { id: Gesture; t: number } | null = null;
  /** change colours and accessories; set for visitors */
  dress: ((l: Look) => void) | null = null;
  private bones = new Map<string, THREE.Object3D>();
  private lift: number;
  /** joints that get adjusted on top of the recording, and their recorded values */
  private touched: { o: THREE.Object3D; q: THREE.Quaternion }[];
  private hipY: number;
  /** head, hair and lashes */
  private face: THREE.Material[] = [];

  constructor(private model: THREE.Group, mv: Moves) {
    this.root.add(model);
    model.traverse((o) => { if (o.name.startsWith('Bip01')) this.bones.set(o.name, o); if (o instanceof THREE.Mesh && /head|opacity/.test((o.material as THREE.Material).name)) this.face.push(o.material as THREE.Material); });
    const hips = this.bones.get('Bip01')!;
    // people have different leg lengths; the movements were recorded on one pair of legs
    this.lift = (model.userData.pelvis ??= hips.position.y) - mv.pelvis;
    this.walkSpeed = mv.walkSpeed;
    this.hipY = hips.position.y;
    this.touched = ['Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap((s) => ['UpperArm', 'Forearm', 'Hand', ...['0', '01', '1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'].map((f) => `Finger${f}`)].map((n) => `${s} ${n}`))].map((n) => ({ o: this.get(n), q: this.get(n).quaternion.clone() }));
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = Object.fromEntries(Object.entries(mv.clips).map(([id, c]) => [id, this.mixer.clipAction(c)])) as Record<ClipId, THREE.AnimationAction>;
    for (const a of Object.values(this.actions)) { a.play(); a.weight = 0; }
    this.actions.stand.weight = 1;
    this.signs = Object.fromEntries(gestures.map((id) => [id, this.mixer.clipAction(mv.gestures[id])])) as Record<Gesture, THREE.AnimationAction>;
    for (const m of this.face) m.colorWrite = m.depthWrite = true;
  }

  private get(n: string) { return this.bones.get(bone(`Bip01 ${n}`))!; }

  /** Ease the clip weights towards the given mix. Anything left out fades away. */
  blend(target: Partial<Record<ClipId, number>>, dt: number, rate = 7) {
    const k = 1 - Math.exp(-dt * rate);
    for (const [id, a] of Object.entries(this.actions)) a.weight += ((target[id as ClipId] ?? 0) - a.weight) * k;
  }
  /** Wave, nod and so on, over the top of whatever the body is doing. */
  gesture(id: Gesture) {
    if (this.sign) this.signs[this.sign.id].stop();
    this.sign = { id, t: 0 }; const a = this.signs[id]; a.reset(); a.weight = 0; a.play();
  }
  get gesturing() { return !!this.sign; }
  private signal(dt: number) {
    if (!this.sign) return;
    const s = this.sign, a = this.signs[s.id], end = Math.min(GESTURE_SECONDS[s.id], a.getClip().duration); s.t += dt;
    const f = THREE.MathUtils.smoothstep(Math.min(s.t / 0.3, (end - s.t) / 0.4), 0, 1);
    // the mixer averages by weight, so a heavy one takes over the joints it has
    a.weight = f / (1.02 - f);
    if (s.t >= end) { a.stop(); this.sign = null; }
  }
  set stride(v: number) { this.actions.walk.timeScale = v; }
  /** 0..1 through a full stride; a foot lands twice per stride */
  get stridePhase() { return this.actions.walk.time / this.actions.walk.getClip().duration; }

  /** Seen through your own eyes, your head would be in the way. It is left undrawn but still casts its shadow. */
  showHead(on: boolean) { if (on === this.headShown) return; this.headShown = on; for (const m of this.face) m.colorWrite = m.depthWrite = on; for (const o of this.hats) o.visible = on; }
  private headShown = true;
  private hats: THREE.Object3D[] = [];
  onHead(o: THREE.Object3D) { this.hats.push(o); o.visible = this.headShown; }
  strip(o?: THREE.Object3D) { if (!o) return; this.hats = this.hats.filter((h) => h !== o); o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }

  /** Advance the movement. Place the root first, then call `look` and `reach` after this. */
  update(dt: number) {
    // the mixer leaves a joint alone when its recording has not changed, so undo last frame's adjustments first
    const hips = this.bones.get('Bip01')!;
    for (const t of this.touched) t.o.quaternion.copy(t.q);
    hips.position.y = this.hipY;
    this.signal(dt);
    this.mixer.update(dt);
    for (const t of this.touched) t.q.copy(t.o.quaternion);
    this.hipY = hips.position.y;
    hips.position.y += this.lift;
    this.root.updateWorldMatrix(true, true);
  }

  /** Turn the head (and a little of the neck) sideways and down, in radians from straight ahead. */
  look(yaw: number, pitch: number) {
    this.root.getWorldQuaternion(q0);
    const right = D.set(1, 0, 0).applyQuaternion(q0);
    for (const [n, share] of [['Spine2', 0.15], ['Neck', 0.35], ['Head', 0.5]] as const) {
      turnWorld(this.get(n), q1.setFromAxisAngle(UP, yaw * share));
      if (n !== 'Spine2') turnWorld(this.get(n), q1.setFromAxisAngle(right, pitch * share));
    }
  }

  /** Bend one arm so the hand arrives at a point in the room. */
  reach(side: 'L' | 'R', to: THREE.Vector3, weight: number) {
    if (weight < 0.002) return;
    const upper = this.get(`${side} UpperArm`), fore = this.get(`${side} Forearm`), hand = this.get(`${side} Hand`);
    const u0 = upper.quaternion.clone(), f0 = fore.quaternion.clone();
    upper.getWorldPosition(A); fore.getWorldPosition(B); hand.getWorldPosition(C);
    const a = A.distanceTo(B), b = B.distanceTo(C), dir = D.copy(to).sub(A), d = Math.min(dir.length(), (a + b) * 0.985);
    dir.normalize();
    // elbows fall down and slightly outwards
    this.root.getWorldQuaternion(q0);
    const pole = E.set(side === 'L' ? 0.45 : -0.45, -1, -0.25).applyQuaternion(q0);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const elbow = pole.multiplyScalar(Math.sqrt(1 - cos * cos) * a).addScaledVector(dir, cos * a).add(A);
    turnWorld(upper, q1.setFromUnitVectors(B.sub(A).normalize(), C.copy(elbow).sub(A).normalize()));
    const wrist = dir.multiplyScalar(d).add(A);
    fore.getWorldPosition(B); hand.getWorldPosition(C);
    turnWorld(fore, q1.setFromUnitVectors(C.sub(B).normalize(), wrist.sub(B).normalize()));
    if (weight < 1) {
      upper.quaternion.copy(u0.slerp(upper.quaternion, weight)); fore.quaternion.copy(f0.slerp(fore.quaternion, weight));
      upper.updateWorldMatrix(false, true);
    }
  }
  /** Set a hand's direction: where the fingers point and which way the thumb is, then close the fingers. */
  hold(side: 'L' | 'R', fingers: THREE.Vector3, thumb: THREE.Vector3, curl: number, weight: number) {
    if (weight < 0.002) return;
    const h = this.get(`${side} Hand`), rest = h.quaternion.clone();
    // the model's own idea of fingers and thumb, read from where its finger joints sit
    const f = A.copy(this.get(`${side} Finger2`).position).normalize();
    const t = B.copy(this.get(`${side} Finger0`).position); t.addScaledVector(f, -t.dot(f)).normalize();
    m0.makeBasis(f, t, C.crossVectors(f, t));
    const F = D.copy(fingers).normalize(), T = E.copy(thumb); T.addScaledVector(F, -T.dot(F)).normalize();
    m1.makeBasis(F, T, C.crossVectors(F, T)).multiply(m0.transpose());
    h.parent!.getWorldQuaternion(q2);
    h.quaternion.copy(q2.invert().multiply(q1.setFromRotationMatrix(m1)));
    h.quaternion.copy(rest.slerp(h.quaternion, weight));
    h.updateWorldMatrix(false, true);
    if (curl) {
      const axis = C.crossVectors(T, F).multiplyScalar(side === 'R' ? 1 : -1); // palm
      const hinge = axis.cross(F).negate().normalize().clone();
      for (const n of ['1', '2', '3', '4']) for (const j of ['', '1', '2']) turnWorld(this.get(`${side} Finger${n}${j}`), q1.setFromAxisAngle(hinge, curl * weight * (j ? 0.75 : 0.5)));
    }
  }
  headPosition(out: THREE.Vector3) { return this.get('Head').getWorldPosition(out); }

  dispose() {
    this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.root.removeFromParent();
    // geometry and pictures are shared with others; only the dyed materials belong to this person
    if (this.dress) this.model.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { (o.material as THREE.Material).dispose(); o.skeleton.dispose(); } });
  }
}
