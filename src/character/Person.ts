import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PersonInfo } from '../config/people';
import { litByLamps } from '../world/lampVolume';

export type ClipId = 'idle' | 'stand' | 'walk' | 'table' | 'lounge' | 'talk' | 'hold';
interface Moves { clips: Record<ClipId, THREE.AnimationClip>; walkSpeed: number; pelvis: number }

const base = import.meta.env.BASE_URL + 'people/';
const moves = new Map<string, Promise<Moves>>(), models = new Map<string, Promise<THREE.Group>>();
const bone = (n: string) => n.replace(/ /g, '_');

/** One packed file of movements per body type, written by scripts/people/pack.mjs. */
async function fetchMoves(body: string): Promise<Moves> {
  const res = await fetch(`${base}moves-${body}.bin`);
  if (!res.ok) throw new Error(`Movements missing: ${res.status}`);
  const buf = await res.arrayBuffer(), len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { clips: Record<ClipId, { duration: number; speed: number; root: [number, number]; tracks: Record<string, [number, number]> }> };
  const data = new Int16Array(buf, 4 + len);
  const read = (at: number, n: number, k: number) => Float32Array.from(data.subarray(at, at + n), (v) => (v / 32767) * k);
  const times = (n: number, d: number) => Float32Array.from({ length: n }, (_, i) => (n > 1 ? (i / (n - 1)) * d : 0));
  const clips = {} as Moves['clips'];
  for (const [id, c] of Object.entries(head.clips) as [ClipId, (typeof head.clips)[ClipId]][]) {
    clips[id] = new THREE.AnimationClip(id, c.duration, [
      new THREE.VectorKeyframeTrack('Bip01.position', times(c.root[1], c.duration), read(c.root[0], c.root[1] * 3, 2)),
      ...Object.entries(c.tracks).map(([n, [at, k]]) => new THREE.QuaternionKeyframeTrack(`${bone(n)}.quaternion`, times(k, c.duration), read(at, k * 4, 1))),
    ]);
  }
  return { clips, walkSpeed: head.clips.walk.speed, pelvis: read(head.clips.idle.root[0], 3, 2)[1] };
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
/** Resolves to someone ready to stand in the room. */
export async function loadPerson(info: PersonInfo) {
  const [model, mv] = await Promise.all([once(models, info.id, () => fetchModel(info.id)), once(moves, info.body, () => fetchMoves(info.body))]);
  return new Person(model, mv);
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
    this.showHead(true);
  }

  private get(n: string) { return this.bones.get(bone(`Bip01 ${n}`))!; }

  /** Ease the clip weights towards the given mix. Anything left out fades away. */
  blend(target: Partial<Record<ClipId, number>>, dt: number, rate = 7) {
    const k = 1 - Math.exp(-dt * rate);
    for (const [id, a] of Object.entries(this.actions)) a.weight += ((target[id as ClipId] ?? 0) - a.weight) * k;
  }
  set stride(v: number) { this.actions.walk.timeScale = v; }
  /** 0..1 through a full stride; a foot lands twice per stride */
  get stridePhase() { return this.actions.walk.time / this.actions.walk.getClip().duration; }

  /** Seen through your own eyes, your head would be in the way. It is left undrawn but still casts its shadow. */
  showHead(on: boolean) { for (const m of this.face) m.colorWrite = m.depthWrite = on; }

  /** Advance the movement. Place the root first, then call `look` and `reach` after this. */
  update(dt: number) {
    // the mixer leaves a joint alone when its recording has not changed, so undo last frame's adjustments first
    const hips = this.bones.get('Bip01')!;
    for (const t of this.touched) t.o.quaternion.copy(t.q);
    hips.position.y = this.hipY;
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

  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.root.removeFromParent(); }
}
