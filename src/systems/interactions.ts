import { spots } from '../world/layout';
import { world } from '../world/simulation';
import { occupied } from '../net/link';
import type { Point } from './collision';

export type InteractionKind = 'seat' | 'reception' | 'books' | 'stove' | 'record' | 'cat' | 'door';

export interface Interaction {
  id: string;
  kind: InteractionKind;
  label: string;
  /** where the marker floats */
  at: [number, number, number];
  /** the point on the floor distance is measured to, and how close is close enough */
  x: number; z: number; reach: number;
}

export const interactions: Interaction[] = [
  ...world.seats.map((s): Interaction => ({
    id: s.id, kind: 'seat', label: s.label, x: s.x, z: s.z, reach: s.kind === 'bench' ? 1.15 : 1,
    at: [s.x, s.y + s.h + (s.kind === 'stool' || s.kind === 'bench' ? 0.38 : 0.62), s.z],
  })),
  { id: 'reception', kind: 'reception', label: 'Ring the bell', x: -3.75, z: 3.0, reach: 1.15, at: [spots.bell[0], 1.42, spots.bell[2]] },
  { id: 'books', kind: 'books', label: 'Browse the shelves', x: 8.55, z: -2.2, reach: 1.35, at: [8.5, 1.75, -2.2] },
  { id: 'stove', kind: 'stove', label: 'Put a log on the fire', x: 7.95, z: 2.75, reach: 1.05, at: [7.85, 1.0, 2.95] },
  { id: 'record', kind: 'record', label: 'Play the record', x: 8.3, z: 5.05, reach: 1.05, at: [8.5, 1.12, 5.05] },
  { id: 'cat', kind: 'cat', label: 'Stroke the cat', x: spots.cat[0], z: -5.4, reach: 0.95, at: [spots.cat[0], 0.95, -5.6] },
  { id: 'door', kind: 'door', label: 'Step outside', x: 0, z: 5.75, reach: 0.95, at: [0, 1.5, 5.95] },
];
export const interactionById = new Map(interactions.map((i) => [i.id, i]));

/** The closest thing in reach, favouring what the visitor is facing. */
export function pickInteraction(p: Point, heading: number): Interaction | null {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let best: Interaction | null = null, bestScore = Infinity;
  for (const it of interactions) {
    if (it.kind === 'seat' && occupied.has(it.id)) continue;
    const dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz);
    if (d > it.reach) continue;
    const facing = d > 0.05 ? (dx * fx + dz * fz) / d : 1;
    const score = d - facing * 0.45 - (it.kind === 'seat' ? 0 : 0.12);
    if (score < bestScore) { bestScore = score; best = it; }
  }
  return best;
}
