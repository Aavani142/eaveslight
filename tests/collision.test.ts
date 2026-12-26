import { describe, expect, it } from 'vitest';
import { moveCircle, overlaps, solidAt, type Collider } from '../src/systems/collision';

const box: Collider = { type: 'box', x: 0, z: 0, hw: 1, hd: 0.5, rot: 0, h: 1 };
const R = 0.2;

describe('moveCircle', () => {
  it('stops at a wall', () => {
    const p = moveCircle({ x: 0, z: 2 }, 0, -3, R, [box]);
    expect(p.z).toBeCloseTo(0.7, 2);
  });
  it('slides along a wall instead of sticking', () => {
    const p = moveCircle({ x: -0.8, z: 0.71 }, 0.6, -0.6, R, [box]);
    expect(p.x).toBeGreaterThan(-0.3);
    expect(p.z).toBeGreaterThanOrEqual(0.699);
  });
  it('does not tunnel through thin things in one long step', () => {
    const thin: Collider = { ...box, hd: 0.03 };
    expect(moveCircle({ x: 0, z: 1 }, 0, -8, R, [thin]).z).toBeGreaterThan(0.2);
  });
  it('respects rotated boxes', () => {
    const turned: Collider = { ...box, rot: Math.PI / 2 };
    expect(overlaps(0, 0.9, R, [turned])).toBe(true);
    expect(overlaps(0.9, 0, R, [turned])).toBe(false);
  });
  it('goes round circles', () => {
    const c: Collider = { type: 'circle', x: 0, z: 0, r: 0.4, h: 1 };
    const p = moveCircle({ x: 0.05, z: 1 }, 0, -0.9, R, [c]);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(0.599);
  });
});

describe('solidAt', () => {
  it('lets the camera look over low furniture but not through it', () => {
    expect(solidAt(0, 0.5, 0, 0.1, [box])).toBe(true);
    expect(solidAt(0, 1.6, 0, 0.1, [box])).toBe(false);
  });
});
