import { BEAT, BUNDLE, type Steps, type Visitor } from './protocol';
import { angleDelta } from '../systems/view';

interface Sample { t: number; x: number; z: number; h: number }
/** Where someone else is, moment to moment. It changes many times a second, so it stays outside React. */
export interface Track { buf: Sample[]; x: number; z: number; h: number; seat: string | null; from: { x: number; z: number }; stand: { x: number; z: number } | null; sit: number; gesture: string | null; /** the last bundle of steps we have, and how far their clock is from ours */ n: number; skew: number; /** still walking in from the door */ door: boolean; bubble: { text: string; until: number } | null }

export const tracks = new Map<number, Track>();
/** Drawing a little in the past means there is nearly always a next position to walk towards. */
export const DELAY = BUNDLE + BEAT + 100;

export function startTrack(v: Visitor, door = false, now = performance.now()): Track {
  const t: Track = { buf: [{ t: now - 1000, x: v.x, z: v.z, h: v.h }], x: v.x, z: v.z, h: v.h, seat: v.seat, from: v.stand ?? { x: v.x, z: v.z }, stand: v.stand, sit: v.seat ? 1 : 0, gesture: null, n: v.n, skew: Infinity, door: false, bubble: null };
  // someone new walks in from the door rather than appearing in the middle of the floor
  if (door && !v.seat) { t.door = true; const d = { x: 0, z: 5.5 }; t.x = d.x; t.z = d.z; t.buf = [{ t: now, ...d, h: v.h }, { t: now + (Math.hypot(v.x - d.x, v.z - d.z) / 1.5) * 1000, x: v.x, z: v.z, h: v.h }]; }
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
/** Adds a bundle of someone's steps. Their clock is matched to ours by the quickest bundle so far, so an uneven connection does not show. */
export function addSteps(t: Track, { n, t: sent, s }: Steps, now = performance.now()) {
  if (n <= t.n || !s.length) return;
  t.n = n; t.skew = Math.min(t.skew + 4, now - sent);
  const at = s.map(([ago]) => sent + t.skew - ago), last = t.buf[t.buf.length - 1];
  if (t.door && last.t > at[0]) { const here = readTrack({ ...t, buf: [...t.buf] }, now - DELAY); t.buf = [{ ...here, t: Math.min(now - DELAY, at[0] - 1) }]; }
  // after standing still, start walking from now and not from when they last moved
  else if (at[0] - last.t > BEAT * 3) t.buf.push({ ...last, t: at[0] - BEAT });
  t.door = false;
  s.forEach(([, x, z, h], i) => t.buf.push({ t: Math.max(at[i], t.buf[t.buf.length - 1].t + 1), x, z, h }));
  if (t.buf.length > 60) t.buf.splice(0, t.buf.length - 60);
}
export function settle(t: Track, x: number, z: number, now = performance.now()) { t.buf = [{ t: now - 1000, x, z, h: t.h }]; }
