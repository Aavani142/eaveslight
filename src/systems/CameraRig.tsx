import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useCafe } from '../state/useCafe';
import { world } from '../world/simulation';
import { room, roofSlope } from '../world/plan';
import { input, listenToPointer } from './input';
import { player } from './player';
import { solidAt } from './collision';
import { angleDelta, dampAngle, ease, view } from './view';

const outsidePos = new THREE.Vector3(1.9, 1.6, 15.6), outsideLook = new THREE.Vector3(-2.1, 2.15, 6);
const desired = new THREE.Vector3(), target = new THREE.Vector3(), look = new THREE.Vector3(), probe = new THREE.Vector3();

/** Furthest clear distance from the target towards the camera. */
function clearDistance(from: THREE.Vector3, to: THREE.Vector3) {
  const full = from.distanceTo(to), steps = 18;
  for (let i = 2; i <= steps; i++) {
    probe.lerpVectors(from, to, i / steps);
    const ceiling = room.ridge - Math.abs(probe.z) * roofSlope - 0.45;
    if (probe.y > ceiling || solidAt(probe.x, probe.y, probe.z, 0.16, world.colliders)) return (full * (i - 1)) / steps;
  }
  return full;
}

export function CameraRig() {
  const { camera, gl } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const s = useRef({ t: 0, dist: 3, seat: null as string | null, gaze: 0, gazeYaw: 0, gazePitch: 0, px: 0, py: 0, phase: '' });
  useEffect(() => listenToPointer(gl.domElement), [gl]);

  useFrame(({ clock, pointer, size }, rawDt) => {
    const dt = Math.min(rawDt, 0.05), r = s.current, cafe = useCafe.getState();
    const portrait = size.width < size.height;
    let fov = portrait ? 64 : 48;
    const dx = input.look.dx, dy = input.look.dy, zoom = input.zoom;
    input.look.dx = input.look.dy = input.zoom = 0;
    if (r.phase !== cafe.phase) { if (cafe.phase === 'entering') r.t = 0; if (cafe.phase === 'inside') r.dist = Math.min(view.dist, 2.7); r.phase = cafe.phase; }

    if (view.override) {
      cam.position.set(...view.override.pos); cam.lookAt(...view.override.look);
      if (cam.fov !== (view.override.fov ?? 48)) { cam.fov = view.override.fov ?? 48; cam.updateProjectionMatrix(); }
      return;
    }

    if (cafe.phase !== 'inside') {
      // on the lane: a slow drift that follows the pointer a little
      const t = clock.elapsedTime;
      r.px = THREE.MathUtils.damp(r.px, pointer.x, 1.5, dt); r.py = THREE.MathUtils.damp(r.py, pointer.y, 1.5, dt);
      desired.copy(outsidePos).add(probe.set(r.px * 0.5 + Math.sin(t * 0.12) * 0.25, r.py * 0.18 + Math.sin(t * 0.17) * 0.05, portrait ? 2.6 : 0));
      look.copy(outsideLook); if (portrait) look.set(0.2, 2.9, 6);
      if (cafe.phase === 'entering') {
        r.t += dt;
        const e = ease(r.t / 2.6);
        target.set(player.x, player.y + 1.3, player.z);
        probe.set(player.x * 0.6, 1.92, Math.max(player.z + 3.05, 5.72));
        desired.lerp(probe, e); look.lerp(target, e);
      }
      cam.position.copy(desired); cam.lookAt(look);
      view.pitch = 0.2; view.dist = 3.1;
    } else {
      if (cafe.seatId !== r.seat) {
        r.seat = cafe.seatId;
        if (player.seat && r.seat) {
          // settle on whichever side of the seat has the most room for the camera
          let best = -1;
          for (const off of [0.6, -0.6, 2.6, -2.6, Math.PI]) {
            const yaw = player.seat.rot + off;
            target.set(player.seat.x, player.seat.y + 1.1, player.seat.z);
            desired.set(target.x - Math.sin(yaw) * 2.6, target.y + 0.6, target.z - Math.cos(yaw) * 2.6);
            const c = clearDistance(target, desired) + (Math.abs(off) < 1 ? 0.35 : 0) - Math.abs(angleDelta(view.yaw, yaw)) * 0.12;
            if (c > best) { best = c; view.goal = yaw; }
          }
        } else view.goal = null;
        r.gazeYaw = r.gazePitch = 0;
      }
      r.gaze = cafe.gazing ? Math.min(1, r.gaze + dt / 1.3) : Math.max(0, r.gaze - dt / 0.9);

      if (cafe.gazing) {
        r.gazeYaw = THREE.MathUtils.clamp(r.gazeYaw + dx * 0.003, -0.75, 0.75);
        r.gazePitch = THREE.MathUtils.clamp(r.gazePitch + dy * 0.002, -0.3, 0.35);
      } else {
        if (dx || dy) view.goal = null;
        view.yaw += dx * 0.0052;
        view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.0038, -0.12, 1.05);
        view.dist = THREE.MathUtils.clamp(view.dist + zoom, 1.3, 6.5);
      }
      if (view.goal !== null) { view.yaw = dampAngle(view.yaw, view.goal, 2.4, dt); if (Math.abs(angleDelta(view.yaw, view.goal)) < 0.01) view.goal = null; }
      else if (player.mode === 'walking' && player.speed > 0.5 && performance.now() - input.lastLook > 1400) {
        // drift round behind the walker, but never swing if they walk towards the camera
        const d = angleDelta(view.yaw, player.heading);
        if (Math.abs(d) < 2.3) view.yaw += d * (1 - Math.exp(-dt * 0.75));
      }

      target.set(player.x, player.y + THREE.MathUtils.lerp(1.38, 1.02, player.sit), player.z);
      const c = Math.cos(view.pitch);
      desired.set(target.x - Math.sin(view.yaw) * c * view.dist, target.y + Math.sin(view.pitch) * view.dist + 0.1, target.z - Math.cos(view.yaw) * c * view.dist);
      const free = clearDistance(target, desired);
      // pull in at once when blocked, ease back out when clear
      r.dist = free < r.dist ? THREE.MathUtils.damp(r.dist, free, 22, dt) : THREE.MathUtils.damp(r.dist, free, 3.5, dt);
      desired.sub(target).setLength(Math.max(0.55, r.dist)).add(target);
      look.copy(target);

      if (r.gaze > 0) {
        const e = ease(r.gaze), gx = player.seat?.x ?? player.x;
        desired.lerp(probe.set(gx, 1.32, -5.05), e);
        const yaw = Math.PI + r.gazeYaw;
        look.lerp(probe.set(gx + Math.sin(yaw) * 6, 1.32 + 0.05 - r.gazePitch * 6, -5.05 + Math.cos(yaw) * 6), e);
        fov = THREE.MathUtils.lerp(fov, portrait ? 62 : 44, e);
      }
      const k = 1 - Math.exp(-dt * 16);
      cam.position.lerp(desired, r.gaze > 0 ? 1 : k);
      cam.lookAt(look);
    }
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}
