import { describe, expect, it } from 'vitest';
import { menu, sayOrder } from '../src/config/menu';
import { overlaps } from '../src/systems/collision';
import { floor, onTable, places, servePoints } from '../src/systems/places';
import { posts, waiterOf } from '../src/systems/staff';
import { spots } from '../src/world/layout';
import { world } from '../src/world/simulation';

const solid = world.colliders.filter((c) => !(c.type === 'box' && c.gate));

describe.each(world.seats)('service at $id', (seat) => {
  const place = places.get(seat.id)!, stand = servePoints.get(seat.id)!;
  it('has a patch of table in front of it', () => {
    const d = Math.hypot(place.x - seat.x, place.z - seat.z);
    expect(d).toBeGreaterThan(0.3); expect(d).toBeLessThan(1.7);
    // cup and plate must both rest on something solid
    for (const right of [0.225, -0.225]) { const p = onTable(place, right, 0.13); expect(overlaps(p.x, p.z, 0.06, world.colliders)).toBe(true); }
  });
  const home = posts[waiterOf(seat.id)];
  it('is looked after by the right person', () => { expect(waiterOf(seat.id)).toBe(seat.zone === 'bar' ? 'barista' : 'server'); });
  it('can be reached with an order, and left again', () => {
    expect(overlaps(stand.x, stand.z, 0.22, solid)).toBe(false);
    expect(Math.hypot(stand.x - seat.x, stand.z - seat.z)).toBeGreaterThan(0.6);
    expect(Math.hypot(stand.x - place.x, stand.z - place.z)).toBeLessThan(1.7);
    for (const [a, b] of [[home, stand], [stand, spots.collect], [spots.collect, stand], [stand, home]]) {
      const way = floor.route(a, b)!;
      expect(way).not.toBeNull();
      let from = { x: a.x, z: a.z } as { x: number; z: number };
      for (const p of way) { for (let t = 0; t <= 1; t += 0.1) expect(overlaps(from.x + (p.x - from.x) * t, from.z + (p.z - from.z) * t, 0.18, solid)).toBe(false); from = p; }
      expect(Math.hypot(from.x - b.x, from.z - b.z)).toBeLessThan(0.15);
    }
  });
});

it('gives every dish a name, a description and at least one portion', () => {
  expect(new Set(menu.map((d) => d.id)).size).toBe(menu.length);
  for (const d of menu) { expect(d.name && d.note && d.said).toBeTruthy(); expect(d.portions).toBeGreaterThan(0); }
  expect(sayOrder(['flat', 'tart'])).toBe('a flat white and a cherry tart');
});
