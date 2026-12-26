import * as THREE from 'three';

/** Shared camera state. `yaw` uses the same convention as player headings: 0 looks along +z. */
export const view = {
  yaw: Math.PI, pitch: 0.2, dist: 3.1,
  /** when set, yaw eases to this value */
  goal: null as number | null,
  /** pins the camera; only the development tools set this */
  override: null as null | { pos: [number, number, number]; look: [number, number, number]; fov?: number },
};

/** The on-screen label that floats beside whatever is in reach. */
export const promptAnchor: { el: HTMLElement | null } = { el: null };

export const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + angleDelta(a, b) * (1 - Math.exp(-k * dt));
export const ease = (t: number) => { const x = THREE.MathUtils.clamp(t, 0, 1); return x * x * (3 - 2 * x); };
