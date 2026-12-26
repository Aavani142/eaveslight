import { Batch } from './build/Batch';
import type { Vec3 } from './build/Batch';
import { layout, spots, type ZoneId } from './layout';
import { dais, daisOpening, room } from './plan';
import type { SeatKind } from './furniture/types';
import type { Collider } from '../systems/collision';

export interface Seat { id: string; x: number; z: number; /** floor level under the seat */ y: number; /** cushion height above floor */ h: number; rot: number; kind: SeatKind; zone: ZoneId; label: string }

const turn = (x: number, z: number, r: number) => [x * Math.cos(r) + z * Math.sin(r), -x * Math.sin(r) + z * Math.cos(r)] as const;

/** Everything the simulation needs to know about the room. Pure data: no textures, no DOM. */
export function readLayout() {
  const colliders: Collider[] = [];
  const seats: Seat[] = [];
  const steam: Vec3[] = [];
  for (const p of layout) {
    const r = p.rot ?? 0, y = p.y ?? 0;
    for (const c of p.piece.colliders ?? []) {
      const [dx, dz] = turn(c.x, c.z, r);
      if (c.type === 'circle') colliders.push({ type: 'circle', x: p.x + dx, z: p.z + dz, r: c.r, h: c.h + y });
      else colliders.push({ type: 'box', x: p.x + dx, z: p.z + dz, hw: c.w / 2, hd: c.d / 2, rot: r, h: c.h + y, gate: c.gate });
    }
    (p.piece.seats ?? []).forEach((s, i) => {
      const [dx, dz] = turn(s.x, s.z, r);
      seats.push({ id: `${p.id}:${i}`, x: p.x + dx, z: p.z + dz, y, h: s.h, rot: r + (s.face ?? 0), kind: s.kind, zone: p.zone!, label: p.label! });
    });
    for (const [sx, sy, sz] of p.piece.steam ?? []) {
      const [dx, dz] = turn(sx, sz, r);
      steam.push([p.x + dx, y + sy, p.z + dz]);
    }
  }
  const wall = (x: number, z: number, w: number, d: number) => colliders.push({ type: 'box', x, z, hw: w / 2, hd: d / 2, rot: 0, h: 10 });
  const T = 1;
  wall(0, room.z0 - T / 2, 20, T); wall(0, room.z1 + T / 2, 20, T);
  wall(room.x0 - T / 2, 0, T, 14); wall(room.x1 + T / 2, 0, T, 14);
  // the step only exists at the opening; beside it the platform edge is a kerb
  const kerb = (z0: number, z1: number) => colliders.push({ type: 'box', x: dais.stepX + 0.17, z: (z0 + z1) / 2, hw: 0.18, hd: (z1 - z0) / 2, rot: 0, h: 0.16 });
  kerb(dais.z0, daisOpening.z0); kerb(daisOpening.z1, dais.z1);
  const rc = spots.recordCabinet;
  colliders.push({ type: 'box', x: rc.x, z: rc.z, hw: 0.44, hd: 0.22, rot: rc.rot, h: 0.72 });
  return { colliders, seats, steam };
}

/** Draw every placed piece into a batch. */
export function furnish(b: Batch) {
  for (const p of layout) b.at([p.x, p.y ?? 0, p.z], p.rot ?? 0, () => p.piece.build(b));
}
