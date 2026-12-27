import { describe, expect, it } from 'vitest';
import { addSteps, readTrack, startTrack } from '../src/net/tracks';
import { randomLook } from '../src/config/avatar';
import type { Visitor } from '../src/net/protocol';

const v: Visitor = { id: 1, username: 'a', name: 'A', status: '', presence: 'available', look: randomLook(() => 0.3), x: 0, z: 0, h: 0, n: 0, pass: 'p', seat: null, stand: null, here: true };
const ordered = (t: ReturnType<typeof startTrack>) => t.buf.every((s, i) => !i || s.t >= t.buf[i - 1].t);
describe('following other people', () => {
  it('fills in the way between two steps', () => { const t = startTrack(v, false, 0); addSteps(t, { n: 1, t: 500, s: [[80, 0, 0, 0], [0, 1, 0, 0]] }, 1080); expect(readTrack(t, 1040).x).toBeCloseTo(0.5); expect(readTrack(t, 5000).x).toBe(1); });
  it('keeps the path through a corner', () => { const t = startTrack(v, false, 0); addSteps(t, { n: 1, t: 0, s: [[400, 0, 0, 0], [200, 2, 0, 0], [0, 2, 2, 0]] }, 1000); expect(readTrack(t, 800)).toMatchObject({ x: 2, z: 0 }); });
  it('starts off from now after standing still, instead of sliding', () => { const t = startTrack(v, false, 0); addSteps(t, { n: 1, t: 0, s: [[0, 1, 0, 0]] }, 60_000); expect(readTrack(t, 30_000).x).toBe(0); });
  it('an uneven connection does not change their pace', () => {
    const t = startTrack(v, false, 0); [0, 180, 20, 240, 60].forEach((late, i) => { const sent = i * 500; addSteps(t, { n: i + 1, t: sent, s: [4, 3, 2, 1, 0].map((k) => [k * 100, (sent - k * 100) / 1000, 0, 0]) }, 10_000 + sent + late); });
    expect(ordered(t)).toBe(true); for (let at = 10_100; at < 11_900; at += 100) expect(readTrack(t, at + 100).x - readTrack({ ...t, buf: [...t.buf] }, at).x).toBeLessThan(0.13);
  });
  it('ignores bundles that arrive twice or too late', () => { const t = startTrack(v, false, 0); addSteps(t, { n: 5, t: 0, s: [[0, 1, 0, 0]] }, 1000); addSteps(t, { n: 4, t: 0, s: [[0, 9, 0, 0]] }, 1100); expect(t.buf[t.buf.length - 1].x).toBe(1); });
  it('turns the short way round', () => { const t = startTrack({ ...v, h: 3 }, false, 0); addSteps(t, { n: 1, t: 80, s: [[80, 0, 0, 3], [0, 0, 0, -3]] }, 1080); expect(Math.abs(readTrack(t, 1040).h)).toBeGreaterThan(3); });
  it('walks newcomers in from the door, and drops that if they move first', () => { const t = startTrack({ ...v, z: 2.5 }, true, 0); expect(readTrack(t, 0).z).toBeCloseTo(5.5); addSteps(t, { n: 1, t: 0, s: [[0, 0, 2.4, 0]] }, 500); expect(t.buf[t.buf.length - 1].z).toBe(2.4); expect(ordered(t)).toBe(true); });
});
