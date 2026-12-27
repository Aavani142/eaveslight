import { BEAT, type Visitor } from './protocol';
import { angleDelta } from '../systems/view';

interface Sample { t: number; x: number; z: number; h: number }
/** Where someone else is, moment to moment. It changes many times a second, so it stays outside React. */
export interface Track { buf: Sample[]; x: number; z: number; h: number; seat: string | null; from: { x: number; z: number }; stand: { x: number; z: number } | null; sit: number; gesture: string | null; bubble: { text: string; until: number } | null }

export const tracks = new Map<number, Track>();
/** Drawing a little in the past means there is nearly always a next position to walk towards. */
export const DELAY = BEAT * 2 + 20;

export function startTrack(v: Visitor, door = false, now = performance.now()): Track {
  const t: Track = { buf: [{ t: now - 1000, x: v.x, z: v.z, h: v.h }], x: v.x, z: v.z, h: v.h, seat: v.seat, from: v.stand ?? { x: v.x, z: v.z }, stand: v.stand, sit: v.seat ? 1 : 0, gesture: null, bubble: null };
  // someone new walks in from the door rather than appearing in the middle of the floor
  if (door && !v.seat) { const d = { x: 0, z: 5.5 }; t.x = d.x; t.z = d.z; t.buf = [{ t: now, ...d, h: v.h }, { t: now + (Math.hypot(v.x - d.x, v.z - d.z) / 1.5) * 1000, x: v.x, z: v.z, h: v.h }]; }
  tracks.set(v.id, t);
  return t;
}
export function readTrack(t: Track, at: number): Sample {
  const b = t.buf;
  while (b.length > 2 && b[1].t <= at) b.shift();
  const p = b[0], q = b[1];
  if (!q || at <= p.t) return p;
  const k = Math.min(1, (at - p.t) / (q.t - p.t || 1));
  return { t: at, x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, h: p.h + angleDelta(p.h, q.h) * k };
}
export function addStep(t: Track, x: number, z: number, h: number, now = performance.now()) {
  const last = t.buf[t.buf.length - 1];
  if (last.t > now) { const here = readTrack({ ...t, buf: [...t.buf] }, now - DELAY); t.buf = [{ ...here, t: now - DELAY }]; }
  // after standing still, start walking from now and not from when they last moved
  else if (now - last.t > BEAT * 3) t.buf.push({ ...last, t: now - BEAT });
  t.buf.push({ t: now, x, z, h });
  if (t.buf.length > 40) t.buf.splice(0, t.buf.length - 40);
}
export function settle(t: Track, x: number, z: number, now = performance.now()) { t.buf = [{ t: now - 1000, x, z, h: t.h }]; }
