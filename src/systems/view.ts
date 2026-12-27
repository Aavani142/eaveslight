import * as THREE from 'three';

/** Shared camera state. `yaw` uses the same convention as player headings: 0 looks along +z. */
export const view = {
  yaw: Math.PI, /** positive looks down */ pitch: 0.2, dist: 3.1,
  /** when set, yaw eases to this value */
  goal: null as number | null,
  /** true while the camera sits in the visitor's own head */
  eyes: false,
  /** 0..1, how far the camera has gone to look out of a window */
  gaze: 0,
  /** pins the camera; only the development tools set this */
  override: null as null | { pos: [number, number, number]; look: [number, number, number]; fov?: number },
};

/** How you see yourself while choosing clothes: which way you have turned, and close up or full length. */
export const mirror = { turn: 0, near: true };

/** The on-screen label that floats beside whatever is in reach. */
export const promptAnchor: { el: HTMLElement | null } = { el: null };

/** A dark sheet over the room that closes for a moment, like a blink, when the view changes. */
export const blink: { el: HTMLElement | null } = { el: null };

export const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + angleDelta(a, b) * (1 - Math.exp(-k * dt));
export const ease = (t: number) => { const x = THREE.MathUtils.clamp(t, 0, 1); return x * x * (3 - 2 * x); };
