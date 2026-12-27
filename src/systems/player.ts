import type { Seat } from '../world/assemble';
import { spots } from '../world/layout';

export const PLAYER_RADIUS = 0.22;
export type PlayerMode = 'walking' | 'sitting-down' | 'seated' | 'standing-up' | 'scripted';

/**
 * Live state of the visitor. It changes every frame, so it stays outside React.
 * useNet.ts sends what others need to see from here.
 */
export const player = {
  x: 1.75, y: 0, z: 9.2,
  heading: Math.PI,
  speed: 0,
  mode: 'scripted' as PlayerMode,
  seat: null as Seat | null,
  /** 0 standing, 1 fully seated */
  sit: 0,
  /** where to return to when standing up */
  stand: { x: 0, z: 0 },
};

export function placeOutside() {
  Object.assign(player, { x: 1.75, y: 0, z: 9.2, heading: Math.PI, speed: 0, mode: 'scripted', seat: null, sit: 0 });
}
export function placeInside(at: { x: number; z: number; h: number } | null = null) {
  Object.assign(player, { x: at?.x ?? spots.spawn.x, y: 0, z: at?.z ?? spots.spawn.z, heading: at?.h ?? spots.spawn.rot, speed: 0, mode: 'walking', seat: null, sit: 0 });
}
