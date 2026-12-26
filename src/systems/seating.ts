import type { Seat } from '../world/assemble';
import { overlaps, type Collider, type Point } from './collision';
import { floorHeight, room } from '../world/plan';

/** Find free floor next to a seat, preferring the side the visitor came from. */
export function findStandPoint(seat: Seat, radius: number, colliders: Collider[], from?: Point): Point | null {
  let best: Point | null = null, bestScore = Infinity;
  for (const dist of [0.5, 0.62, 0.75, 0.9]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = seat.x + Math.sin(a) * dist, z = seat.z + Math.cos(a) * dist;
      if (x < room.x0 || x > room.x1 || z < room.z0 || z > room.z1) continue;
      if (Math.abs(floorHeight(x, z) - seat.y) > 0.01) continue;
      if (overlaps(x, z, radius + 0.02, colliders)) continue;
      const score = dist + (from ? Math.hypot(from.x - x, from.z - z) * 0.8 : 0);
      if (score < bestScore) { bestScore = score; best = { x, z }; }
    }
  }
  return best;
}
