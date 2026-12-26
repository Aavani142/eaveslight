import * as THREE from 'three';
import { Batch } from '../world/build/Batch';
import type { MaterialLibrary } from '../world/materials/library';
import type { AvatarLook } from './avatar';

/** Joint angles in radians. Negative leg/arm angles swing forward. */
export interface Pose {
  hip: number; lean: number; roll: number; twist: number;
  headX: number; headY: number;
  legL: number; legR: number; kneeL: number; kneeR: number;
  armL: number; armR: number; elbowL: number; elbowR: number; spread: number;
}

const BASE = 1.68;
export const HIP = 0.88;

export const standing: Pose = { hip: HIP, lean: 0.02, roll: 0, twist: 0, headX: 0, headY: 0, legL: 0, legR: 0, kneeL: 0.03, kneeR: 0.03, armL: 0.03, armR: 0.03, elbowL: -0.22, elbowR: -0.22, spread: 0.1 };

/** A jointed person assembled from small merged parts. */
export class AvatarRig {
  readonly root = new THREE.Group();
  readonly pose: Pose = { ...standing };
  private j: Record<string, THREE.Group> = {};

  constructor(look: AvatarLook, private mats: MaterialLibrary) {
    this.root.scale.setScalar(look.height / BASE);
    const { skin, top, trousers, shoes, hair } = look;
    const body = this.joint('body', this.root, 0, HIP, 0);

    this.part(body, (b) => {
      b.ball('fabric', trousers, 0.135, [0, 0.015, 0], { scale: [1.08, 0.82, 0.82], seg: 18 });
    });
    const spine = this.joint('spine', body, 0, 0.03, 0);
    this.part(spine, (b) => {
      // knitted jumper: an oval lathe with ribbed hem and collar
      b.lathe('fabric', top.color, [[0.0, -0.06], [0.142, -0.055], [0.15, -0.01], [0.147, 0.09], [0.156, 0.22], [0.166, 0.33], [0.155, 0.41], [0.115, 0.462], [0.06, 0.492], [0, 0.5]], [0, 0, 0], { scale: [1.08, 1, 0.74], seg: 28 });
      b.torus('fabric', top.trim, 0.142, 0.016, [0, -0.045, 0], { rot: [Math.PI / 2, 0, 0], scale: [1.09, 0.76, 1.6], seg: 28 });
      b.torus('fabric', top.trim, 0.062, 0.016, [0, 0.485, 0.004], { rot: [Math.PI / 2 + 0.12, 0, 0], seg: 20 });
      b.cyl('ceramic', skin, [0.043, 0.05, 0.12], [0, 0.535, 0], { seg: 14 });
      if (look.scarf) {
        b.torus('fabric', look.scarf, 0.072, 0.034, [0, 0.498, 0.012], { rot: [Math.PI / 2 + 0.16, 0, 0], scale: [1.08, 1, 1], seg: 24 });
        b.torus('fabric', look.scarf, 0.066, 0.028, [0, 0.532, 0.012], { rot: [Math.PI / 2 - 0.1, 0.1, 0], seg: 24 });
        b.box('fabric', look.scarf, [0.07, 0.29, 0.024], [0.052, 0.34, 0.128], { bevel: 0.011, seg: 2, rot: [0.06, 0, 0.06] });
        b.box('fabric', look.scarf, [0.066, 0.2, 0.024], [0.0, 0.385, 0.135], { bevel: 0.011, seg: 2, rot: [0.02, 0, -0.08] });
      }
      if (look.apron) {
        b.lathe('fabric', look.apron, [[0.152, -0.34], [0.156, -0.02], [0.153, 0.1], [0.162, 0.25]], [0, 0, 0.012], { scale: [1.1, 1, 0.8], seg: 26 });
        for (const s of [-1, 1]) b.tube('fabric', look.apron, [[s * 0.1, 0.24, 0.125], [s * 0.085, 0.42, 0.09], [s * 0.05, 0.505, 0.0], [s * 0.07, 0.4, -0.1]], 0.009, { steps: 14 });
      }
    });

    const head = this.joint('head', spine, 0, 0.575, 0);
    this.part(head, (b) => {
      b.ball('ceramic', skin, 0.1, [0, 0.1, 0.004], { scale: [0.9, 1.12, 0.98], seg: 26 });
      b.ball('ceramic', skin, 0.066, [0, 0.036, 0.024], { scale: [0.98, 0.8, 0.98], seg: 18 });
      b.ball('ceramic', skin, 0.0145, [0, 0.082, 0.104], { scale: [0.85, 1.15, 1], seg: 10 });
      for (const s of [-1, 1]) {
        b.ball('ceramic', skin, 0.021, [s * 0.09, 0.09, 0.0], { scale: [0.45, 1.1, 0.8], seg: 10 });
        b.ball('glaze', '#1f1612', 0.0095, [s * 0.035, 0.102, 0.0925], { scale: [0.9, 1.2, 0.5], seg: 10 });
        b.tube('fabric', hair.color, [[s * 0.02, 0.128, 0.097], [s * 0.036, 0.133, 0.094], [s * 0.052, 0.127, 0.084]], 0.0033, { steps: 6 });
        b.ball('ceramic', '#c26f58', 0.015, [s * 0.05, 0.064, 0.077], { scale: [1, 0.65, 0.3], seg: 8 });
      }
      b.tube('ceramic', '#9a4a3e', [[-0.017, 0.045, 0.0895], [0, 0.0405, 0.093], [0.017, 0.045, 0.0895]], 0.003, { steps: 8 });
      // hair as a swept cap plus style
      b.ball('fabric', hair.color, 0.107, [0, 0.122, -0.014], { scale: [0.96, 1.04, 1.02], rot: [-0.32, 0, 0], seg: 24 });
      b.ball('fabric', hair.color, 0.06, [0.034, 0.183, 0.056], { scale: [1.2, 0.48, 0.72], rot: [0.5, 0.2, -0.32], seg: 14 });
      b.ball('fabric', hair.color, 0.05, [-0.045, 0.176, 0.055], { scale: [0.9, 0.55, 0.7], rot: [0.5, -0.4, 0.5], seg: 14 });
      if (hair.style === 'bob') {
        b.ball('fabric', hair.color, 0.105, [0, 0.055, -0.036], { scale: [1.02, 1, 0.78], seg: 22 });
        for (const s of [-1, 1]) b.ball('fabric', hair.color, 0.046, [s * 0.082, 0.062, 0.012], { scale: [0.55, 1.75, 1.05], seg: 14 });
      } else if (hair.style === 'bun') {
        b.ball('fabric', hair.color, 0.052, [0, 0.205, -0.085], { seg: 16 });
        b.torus('fabric', '#a9583c', 0.032, 0.009, [0, 0.182, -0.066], { rot: [0.9, 0, 0], seg: 16 });
      } else {
        for (const s of [-1, 1]) b.ball('fabric', hair.color, 0.035, [s * 0.084, 0.108, -0.012], { scale: [0.5, 1.2, 1.2], seg: 12 });
      }
    });

    for (const [side, s] of [['L', 1], ['R', -1]] as const) {
      const arm = this.joint(`arm${side}`, spine, s * 0.15, 0.378, 0);
      this.part(arm, (b) => {
        b.ball('fabric', top.color, 0.054, [0, -0.002, 0], { seg: 14 });
        b.lathe('fabric', top.color, [[0.05, -0.27], [0.053, -0.14], [0.056, -0.03], [0.053, 0]], [0, 0, 0], { seg: 16 });
      });
      const elbow = this.joint(`elbow${side}`, arm, 0, -0.27, 0);
      this.part(elbow, (b) => {
        b.ball('fabric', top.color, 0.0505, [0, 0, 0], { seg: 12 });
        b.lathe('fabric', top.color, [[0.04, -0.2], [0.05, -0.13], [0.05, 0]], [0, 0, 0], { seg: 16 });
        b.cyl('fabric', top.trim, [0.041, 0.038, 0.04], [0, -0.21, 0], { seg: 16 });
        b.ball('ceramic', skin, 0.036, [0, -0.268, 0.006], { scale: [0.62, 1.32, 0.95], seg: 14 });
        b.ball('ceramic', skin, 0.014, [-s * 0.012, -0.256, 0.036], { scale: [0.8, 1.7, 0.8], rot: [-0.4, 0, 0], seg: 8 });
      });
      const leg = this.joint(`leg${side}`, body, s * 0.078, -0.02, 0);
      this.part(leg, (b) => {
        b.lathe('fabric', trousers, [[0.058, -0.42], [0.069, -0.22], [0.081, -0.04], [0.074, 0.03], [0, 0.05]], [0, 0, 0], { seg: 18 });
      });
      const knee = this.joint(`knee${side}`, leg, 0, -0.42, 0);
      this.part(knee, (b) => {
        b.ball('fabric', trousers, 0.0585, [0, 0, 0], { seg: 14 });
        b.lathe('fabric', trousers, [[0.05, -0.375], [0.055, -0.36], [0.053, -0.2], [0.058, 0]], [0, 0, 0], { seg: 18 });
        b.box('leather', shoes, [0.082, 0.07, 0.21], [0, -0.4, 0.035], { bevel: 0.032, seg: 3 });
        b.box('leather', '#2a1d16', [0.086, 0.018, 0.22], [0, -0.431, 0.036], { bevel: 0.008, seg: 2 });
        b.cyl('leather', shoes, [0.045, 0.047, 0.07], [0, -0.36, -0.006], { seg: 14 });
      });
    }
    this.apply();
  }

  private joint(name: string, parent: THREE.Object3D, x: number, y: number, z: number) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    this.j[name] = g;
    return g;
  }

  private part(parent: THREE.Object3D, draw: (b: Batch) => void) {
    const b = new Batch(3);
    draw(b);
    for (const [key, geo] of b.build()) {
      const m = new THREE.Mesh(geo, this.mats[key]);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
    }
  }

  apply() {
    const p = this.pose, j = this.j;
    j.body.position.y = p.hip;
    j.body.rotation.set(0, -p.twist * 0.5, p.roll);
    j.spine.rotation.set(p.lean, p.twist, -p.roll * 0.8);
    j.head.rotation.set(p.headX - p.lean * 0.6, p.headY, 0);
    j.legL.rotation.set(p.legL, 0, 0.02);
    j.legR.rotation.set(p.legR, 0, -0.02);
    j.kneeL.rotation.x = p.kneeL;
    j.kneeR.rotation.x = p.kneeR;
    j.armL.rotation.set(p.armL, 0, p.spread);
    j.armR.rotation.set(p.armR, 0, -p.spread);
    j.elbowL.rotation.x = p.elbowL;
    j.elbowR.rotation.x = p.elbowR;
  }

  dispose() {
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
