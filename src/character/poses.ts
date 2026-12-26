import type { SeatKind } from '../world/furniture/types';
import { HIP, standing, type Pose } from './AvatarRig';

const keys = Object.keys(standing) as (keyof Pose)[];
export function mix(out: Pose, a: Pose, b: Pose, t: number) {
  for (const k of keys) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

const scratch: Pose = { ...standing };

/** Standing still: weight shifts and slow breathing. */
export function idlePose(time: number): Pose {
  const breath = Math.sin(time * 1.5), sway = Math.sin(time * 0.45);
  return Object.assign(scratch, standing, {
    hip: HIP - 0.004 + breath * 0.0015, lean: 0.015 + breath * 0.008, roll: sway * 0.012,
    headY: Math.sin(time * 0.31) * 0.16, headX: Math.sin(time * 0.23) * 0.03,
    armL: 0.04 + breath * 0.012, armR: 0.04 - breath * 0.012,
  });
}

/** Phase advances by 2π per full stride. */
export function walkPose(phase: number, pace: number): Pose {
  const s = Math.sin(phase), c = Math.cos(phase), a = 0.36 + pace * 0.13;
  return {
    ...standing,
    hip: HIP - 0.022 + Math.abs(c) * 0.024,
    lean: 0.05 + pace * 0.03, roll: c * 0.022, twist: s * 0.09,
    legL: -s * a, legR: s * a,
    kneeL: 0.12 + Math.max(0, c) * (0.85 + pace * 0.2), kneeR: 0.12 + Math.max(0, -c) * (0.85 + pace * 0.2),
    armL: s * a * 0.85, armR: -s * a * 0.85, elbowL: -0.42, elbowR: -0.42, spread: 0.09,
  };
}

export function seatedPose(kind: SeatKind, cushion: number, time: number): Pose {
  const breath = Math.sin(time * 1.4), glance = Math.sin(time * 0.27);
  const base: Pose = {
    ...standing, hip: cushion + 0.085, lean: 0.04 + breath * 0.008,
    legL: -1.44, legR: -1.4, kneeL: 1.42, kneeR: 1.34,
    armL: -0.62, armR: -0.56, elbowL: -1.02, elbowR: -1.06, spread: 0.05,
    headX: 0.08 + Math.sin(time * 0.19) * 0.05, headY: glance * 0.32,
  };
  if (kind === 'stool') return { ...base, legL: -1.02, legR: -0.94, kneeL: 1.2, kneeR: 1.12, lean: 0.12 };
  if (kind === 'armchair') return { ...base, hip: cushion + 0.075, lean: -0.17 + breath * 0.008, legL: -1.42, legR: -1.42, kneeL: 1.32, kneeR: 1.38, armL: -0.42, armR: -0.42, elbowL: -1.05, elbowR: -1.05, spread: 0.2, headX: 0.02 };
  return base;
}
