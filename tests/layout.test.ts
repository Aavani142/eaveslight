import { describe, expect, it } from 'vitest';
import { overlaps } from '../src/systems/collision';
import { findStandPoint } from '../src/systems/seating';
import { interactions, pickInteraction } from '../src/systems/interactions';
import { PLAYER_RADIUS as R } from '../src/systems/player';
import { spots } from '../src/world/layout';
import { room } from '../src/world/plan';
import { world } from '../src/world/simulation';

const STEP = 0.1;
/** Flood-fill the floor from the doorway using the real colliders. */
function reachable() {
  const key = (i: number, j: number) => `${i},${j}`;
  const start = [Math.round(spots.spawn.x / STEP), Math.round(spots.spawn.z / STEP)];
  const seen = new Set([key(start[0], start[1])]);
  const queue = [start];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, k = key(a, b);
      if (seen.has(k) || overlaps(a * STEP, b * STEP, R, world.colliders)) continue;
      seen.add(k); queue.push([a, b]);
    }
  }
  return [...seen].map((k) => k.split(',').map((n) => Number(n) * STEP) as [number, number]);
}
const floor = reachable();
const near = (x: number, z: number, d: number) => floor.some(([a, b]) => Math.hypot(a - x, b - z) <= d);

describe('the room', () => {
  it('starts the visitor on open floor', () => {
    expect(overlaps(spots.spawn.x, spots.spawn.z, R, world.colliders)).toBe(false);
  });
  it('never lets anyone leave the building or get behind the counter', () => {
    for (const [x, z] of floor) {
      expect(x > room.x0 && x < room.x1 && z > room.z0 && z < room.z1).toBe(true);
      expect(x < -6.7 || (x < -4.6 && z > 2.1)).toBe(false);
    }
  });
  it('has unique seat ids', () => {
    expect(new Set(world.seats.map((s) => s.id)).size).toBe(world.seats.length);
  });
});

describe.each(world.seats)('seat $id', (seat) => {
  it('can be walked to, and has reachable floor to stand up onto', () => {
    const it = interactions.find((i) => i.id === seat.id)!;
    expect(near(seat.x, seat.z, it.reach)).toBe(true);
    const stand = findStandPoint(seat, R, world.colliders);
    expect(stand).not.toBeNull();
    expect(near(stand!.x, stand!.z, STEP)).toBe(true);
  });
});

describe.each(interactions)('interaction $id', (target) => {
  it('can be selected from somewhere the visitor can stand', () => {
    const ok = floor.some(([x, z]) => {
      const heading = Math.atan2(target.x - x, target.z - z);
      return pickInteraction({ x, z }, heading)?.id === target.id;
    });
    expect(ok).toBe(true);
  });
});
