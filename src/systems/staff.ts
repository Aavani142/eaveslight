import type { StaffId } from '../config/people';
import { spots } from '../world/layout';
import { seatById } from '../world/simulation';
import type { Point } from './collision';

export type Manner = 'stand' | 'talk' | 'work';
/** Live state of someone who works here. The character on screen only ever reads it. `spoke` is when they last answered you. */
export interface Worker { x: number; y: number; z: number; heading: number; speed: number; manner: Manner; carrying: boolean; path: Point[]; face: number | null; spoke: number }
const worker = (at: { x: number; z: number; rot: number }): Worker => ({ x: at.x, y: 0, z: at.z, heading: at.rot, speed: 0, manner: 'stand', carrying: false, path: [], face: at.rot, spoke: -1e9 });

export const posts = { server: spots.host, barista: spots.barista };
export const workers: Record<StaffId, Worker> = { server: worker(posts.server), barista: worker(posts.barista) };
export const resetWorkers = () => { for (const id of ['server', 'barista'] as const) Object.assign(workers[id], worker(posts[id])); };

/** Whoever is behind the bar looks after the bar; the tables belong to the other one. */
export const waiterOf = (seatId: string): StaffId => (seatById.get(seatId)?.zone === 'bar' ? 'barista' : 'server');

const TALKING_DISTANCE = 2.6;
/** Who is near enough to talk to, and not busy walking, carrying or working the machine. */
export function whoIsClose(p: Point): StaffId | null {
  let best: StaffId | null = null, near = TALKING_DISTANCE;
  for (const id of ['server', 'barista'] as const) {
    const w = workers[id], d = Math.hypot(w.x - p.x, w.z - p.z);
    if (d < near && !w.path.length && !w.carrying && w.manner !== 'work') { best = id; near = d; }
  }
  return best;
}
