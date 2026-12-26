import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMaterials } from '../world/MaterialsContext';
import { world } from '../world/simulation';
import { floorHeight } from '../world/plan';
import { spots } from '../world/layout';
import { useCafe } from '../state/useCafe';
import { player, PLAYER_RADIUS } from '../systems/player';
import { moveCircle } from '../systems/collision';
import { moveIntent } from '../systems/input';
import { pickInteraction } from '../systems/interactions';
import { angleDelta, dampAngle, ease, view } from '../systems/view';
import { cafeAudio } from '../audio/engine';
import { AvatarRig, standing, type Pose } from './AvatarRig';
import { visitorLook, type AvatarLook } from './avatar';
import { idlePose, mix, seatedPose, walkPose } from './poses';

const WALK = 1.75, BRISK = 2.9;
const arrival = [{ x: 0.1, z: 7.6 }, { x: 0, z: 6.4 }, { x: spots.spawn.x, z: spots.spawn.z }];

/** The visitor: reads input, moves through the room, sits, stands and animates. */
export function Player({ look = visitorLook }: { look?: AvatarLook }) {
  const mats = useMaterials();
  const rig = useMemo(() => new AvatarRig(look, mats), [look, mats]);
  useEffect(() => () => rig.dispose(), [rig]);
  const s = useRef({ vx: 0, vz: 0, phase: 0, walk: 0, step: 0, leg: 0, wait: 0, reported: '' });
  const pose = useMemo<Pose>(() => ({ ...standing }), []);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05), r = s.current, cafe = useCafe.getState(), t = clock.elapsedTime;
    let tx = 0, tz = 0;

    if (cafe.phase === 'entering') {
      // walk in from the lane on our own feet
      r.wait += dt;
      const goal = arrival[r.leg];
      if (!goal) { r.leg = 0; r.wait = 0; r.vx = r.vz = 0; cafe.setPhase('inside'); view.yaw = Math.PI; view.goal = null; }
      else if (r.wait > 0.55) {
        const dx = goal.x - player.x, dz = goal.z - player.z, d = Math.hypot(dx, dz);
        if (d < 0.12) r.leg++;
        const last = r.leg >= arrival.length - 1 ? Math.min(1, 0.35 + d * 0.8) : 1;
        tx = (dx / (d || 1)) * 1.95 * last; tz = (dz / (d || 1)) * 1.95 * last;
      }
    } else if (cafe.phase === 'inside' && player.mode === 'walking' && !cafe.panel) {
      const m = moveIntent();
      const sp = m.brisk ? BRISK : WALK;
      const fx = Math.sin(view.yaw), fz = Math.cos(view.yaw);
      tx = (fx * m.y - fz * m.x) * sp; tz = (fz * m.y + fx * m.x) * sp;
    } else { r.leg = 0; r.wait = 0; }

    // moving off gets you out of a chair
    if (player.mode === 'seated' && !cafe.panel && cafe.phase === 'inside') {
      const m = moveIntent();
      if (Math.hypot(m.x, m.y) > 0.5) cafe.standUp();
    }

    const free = player.mode === 'walking' || player.mode === 'scripted';
    if (free) {
      const k = 1 - Math.exp(-dt * 11);
      r.vx += (tx - r.vx) * k; r.vz += (tz - r.vz) * k;
      const before = { x: player.x, z: player.z };
      const colliders = cafe.phase === 'inside' ? world.colliders : [];
      const next = moveCircle(player, r.vx * dt, r.vz * dt, PLAYER_RADIUS, colliders);
      player.x = next.x; player.z = next.z;
      player.speed = dt > 0 ? Math.hypot(player.x - before.x, player.z - before.z) / dt : 0;
      if (Math.hypot(tx, tz) > 0.1) player.heading = dampAngle(player.heading, Math.atan2(tx, tz), 10, dt);
      player.y = THREE.MathUtils.damp(player.y, floorHeight(player.x, player.z), 14, dt);
      player.sit = 0;
    } else if (player.seat) {
      const seat = player.seat, rate = dt / 0.75;
      r.vx = r.vz = 0; player.speed = 0;
      if (player.mode === 'sitting-down') { player.sit = Math.min(1, player.sit + rate); if (player.sit === 1) player.mode = 'seated'; }
      if (player.mode === 'standing-up') { player.sit = Math.max(0, player.sit - rate); }
      const e = ease(player.sit), back = seat.kind === 'armchair' ? -0.1 : -0.06;
      player.x = THREE.MathUtils.lerp(player.stand.x, seat.x + Math.sin(seat.rot) * back, e);
      player.z = THREE.MathUtils.lerp(player.stand.z, seat.z + Math.cos(seat.rot) * back, e);
      player.y = seat.y;
      player.heading = dampAngle(player.heading, seat.rot, 9, dt);
      if (player.mode === 'standing-up' && player.sit === 0) { player.mode = 'walking'; player.seat = null; }
    }

    // choose an animation and blend towards it
    const moving = THREE.MathUtils.clamp(player.speed / 1.4, 0, 1);
    r.walk = THREE.MathUtils.damp(r.walk, moving, 9, dt);
    r.phase += (player.speed * dt * Math.PI * 2) / (1.18 + player.speed * 0.17);
    const pace = THREE.MathUtils.clamp((player.speed - 1.4) / 1.5, 0, 1);
    mix(pose, idlePose(t), walkPose(r.phase, pace), r.walk);
    if (player.sit > 0 && player.seat) mix(pose, { ...pose }, seatedPose(player.seat.kind, (player.seat.h * 1.68) / look.height, t), ease(player.sit));
    Object.assign(rig.pose, pose);
    rig.apply();
    rig.root.position.set(player.x, player.y, player.z);
    rig.root.rotation.y = player.heading;
    rig.root.visible = !cafe.gazing;

    const foot = Math.floor(r.phase / Math.PI);
    if (foot !== r.step) { r.step = foot; if (player.speed > 0.4) cafeAudio.footstep(player.y > 0.1, player.z > 6.3); }

    if (cafe.phase === 'inside' && player.mode === 'walking') cafe.setNear(pickInteraction(player, player.heading)?.id ?? null);
  });

  return <primitive object={rig.root} />;
}

/** Someone who works here. Stays at their post and looks up when you come close. */
export function Staff({ look, at }: { look: AvatarLook; at: { x: number; z: number; rot: number } }) {
  const mats = useMaterials();
  const rig = useMemo(() => new AvatarRig(look, mats), [look, mats]);
  useEffect(() => () => rig.dispose(), [rig]);
  const turn = useRef(0);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + at.x * 3;
    const dx = player.x - at.x, dz = player.z - at.z, near = Math.hypot(dx, dz) < 3.4;
    const want = near ? THREE.MathUtils.clamp(angleDelta(at.rot, Math.atan2(dx, dz)), -1.1, 1.1) : Math.sin(t * 0.3) * 0.35;
    turn.current = THREE.MathUtils.damp(turn.current, want, 3, Math.min(dt, 0.05));
    Object.assign(rig.pose, idlePose(t), { headY: turn.current * 0.7, twist: turn.current * 0.3, headX: near ? 0 : 0.14, armL: -0.42, armR: -0.46, elbowL: -0.95, elbowR: -0.9, spread: 0.12 });
    rig.apply();
  });
  return <primitive object={rig.root} position={[at.x, 0, at.z]} rotation-y={at.rot} />;
}
