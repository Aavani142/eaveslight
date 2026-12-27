import { describe, expect, it } from 'vitest';
import { addStep, readTrack, startTrack } from '../src/net/tracks';
import { randomLook } from '../src/config/avatar';
import type { Visitor } from '../src/net/protocol';

const v: Visitor = { id: 1, username: 'a', name: 'A', status: '', presence: 'available', look: randomLook(() => 0.3), x: 0, z: 0, h: 0, speed: 0, seat: null, stand: null, here: true };
describe('following other people', () => {
  it('fills in the way between two steps', () => { const t = startTrack(v, false, 0); addStep(t, 0, 0, 0, 1000); addStep(t, 1, 0, 0, 1080); expect(readTrack(t, 1040).x).toBeCloseTo(0.5); expect(readTrack(t, 5000).x).toBe(1); });
  it('starts off from now after standing still, instead of sliding', () => { const t = startTrack(v, false, 0); addStep(t, 1, 0, 0, 60_000); expect(readTrack(t, 30_000).x).toBe(0); });
  it('turns the short way round', () => { const t = startTrack({ ...v, h: 3 }, false, 0); addStep(t, 0, 0, 3, 1000); addStep(t, 0, 0, -3, 1080); expect(Math.abs(readTrack(t, 1040).h)).toBeGreaterThan(3); });
  it('walks newcomers in from the door, and drops that if they move first', () => { const t = startTrack({ ...v, z: 2.5 }, true, 0); expect(readTrack(t, 0).z).toBeCloseTo(5.5); addStep(t, 0, 2.4, 0, 500); expect(t.buf[t.buf.length - 1].z).toBe(2.4); expect(t.buf.every((s, i) => !i || s.t >= t.buf[i - 1].t)).toBe(true); });
});
