import type { Seat } from '../world/assemble';
import { layout, spots } from '../world/layout';
import { dais } from '../world/plan';
import { world } from '../world/simulation';
import type { Point } from './collision';
import { FloorPlan } from './nav';

/** The patch of table in front of a seat. `rot` is the way the sitter faces. */
export interface Place { x: number; y: number; z: number; rot: number }

const spot = (id: string) => layout.find((p) => p.id === id)!;

function findPlace(s: Seat): Place {
  const fx = Math.sin(s.rot), fz = Math.cos(s.rot);
  if (s.zone === 'bar') return { x: -6.08, y: 1.088, z: s.z, rot: s.rot };
  if (s.zone === 'communal') return { x: s.x, y: 0.769, z: spot('communal').z - fz * 0.27, rot: s.rot };
  if (s.id.startsWith('desk')) return { x: s.x, y: dais.h + 0.758, z: spot('desk').z + 0.09, rot: s.rot };
  if (s.id.startsWith('reading')) { const t = spot('side-table'); return { x: t.x, y: dais.h + 0.541, z: t.z, rot: s.rot }; }
  if (s.zone === 'hearth') { const t = spot('coffee-table'); return { x: t.x - fx * 0.12, y: 0.401, z: t.z - fz * 0.12, rot: s.rot }; }
  const t = layout.filter((p) => /^(window-table|small-\d$)/.test(p.id)).reduce((a, b) => (Math.hypot(a.x - s.x, a.z - s.z) < Math.hypot(b.x - s.x, b.z - s.z) ? a : b));
  return { x: t.x, y: 0.756, z: t.z, rot: s.rot };
}
export const places = new Map(world.seats.map((s) => [s.id, findPlace(s)]));

/** A point on the table: `right` of the sitter and `back` towards them. */
export function onTable(p: Place, right: number, back: number): Point {
  const s = Math.sin(p.rot), c = Math.cos(p.rot);
  return { x: p.x - c * right - s * back, z: p.z + s * right - c * back };
}

/** Staff walk through their own gate; everything else is as solid for them as for you. */
export const floor = new FloorPlan(world.colliders.filter((c) => !(c.type === 'box' && c.gate)));

/** Where staff stand to serve a seat: close to the table, in the sitter's view, never on top of them. */
function findServe(s: Seat): Point {
  // the bar is served across the counter
  if (s.zone === 'bar') return { x: spots.barista.x, z: s.z };
  const p = places.get(s.id)!;
  let best: Point | null = null, top = Infinity;
  for (const q of floor.cells((c) => Math.hypot(c.x - p.x, c.z - p.z) < 1.7)) {
    const own = Math.hypot(q.x - s.x, q.z - s.z), away = Math.hypot(q.x - p.x, q.z - p.z);
    if (own < 0.95) continue;
    const angle = Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - s.x, q.z - s.z) - s.rot), Math.cos(Math.atan2(q.x - s.x, q.z - s.z) - s.rot)));
    const crowd = world.seats.reduce((n, o) => n + (o.id !== s.id && Math.hypot(o.x - q.x, o.z - q.z) < 0.55 ? 0.3 : 0), 0);
    const score = Math.abs(away - 0.95) + Math.max(0, angle - 1.1) * 0.7 + crowd;
    if (score < top) { top = score; best = q; }
  }
  return best ?? spots.host;
}
export const servePoints = new Map(world.seats.map((s) => [s.id, findServe(s)]));
