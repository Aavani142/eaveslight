import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useCafe } from '../state/useCafe';
import { world } from '../world/simulation';
import { room, roofSlope } from '../world/plan';
import { input, listenToPointer, mouseLook, releaseMouse } from './input';
import { places, onTable } from './places';
import { hand } from '../world/hand';
import { workers } from './staff';
import type { StaffId } from '../config/people';
import { player } from './player';
import { solidAt } from './collision';
import { angleDelta, blink, dampAngle, ease, mirror, view } from './view';

const outsidePos = new THREE.Vector3(1.9, 1.6, 15.6), outsideLook = new THREE.Vector3(-2.1, 2.15, 6);
const desired = new THREE.Vector3(), target = new THREE.Vector3(), look = new THREE.Vector3(), probe = new THREE.Vector3(), eye = new THREE.Vector3(), ahead = new THREE.Vector3();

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
  const s = useRef({ t: 0, dist: 3, seat: null as string | null, gaze: 0, gazeYaw: 0, gazePitch: 0, px: 0, py: 0, phase: '', eyes: 0, blink: 0, talk: null as StaffId | null, lean: 0, service: 'free', person: true, bob: 0, board: { x: 0, y: 0, z: 0, rot: 0 }, mirror: 0, turn: 0, near: 1 });
  useEffect(() => listenToPointer(gl.domElement), [gl]);

  useFrame(({ clock, pointer, size }, rawDt) => {
    const dt = Math.min(rawDt, 0.05), r = s.current, cafe = useCafe.getState();
    const portrait = size.width < size.height;
    let fov = portrait ? 64 : 48;
    const dx = input.look.dx, dy = input.look.dy, zoom = input.zoom;
    input.look.dx = input.look.dy = input.zoom = 0;
    if (r.phase !== cafe.phase) { if (cafe.phase === 'entering') r.t = 0; if (cafe.phase === 'inside') r.dist = Math.min(view.dist, 2.7); r.phase = cafe.phase; }

    const free = cafe.phase === 'inside' && cafe.firstPerson && !cafe.panel && !cafe.activity && !cafe.gazing;
    mouseLook.allowed = free;
    if (!free) releaseMouse();

    if (view.override) {
      view.eyes = false;
      cam.position.set(...view.override.pos); cam.lookAt(...view.override.look);
      if (cam.fov !== (view.override.fov ?? 48)) { cam.fov = view.override.fov ?? 48; cam.updateProjectionMatrix(); }
      return;
    }

    // choosing what to wear: stand in front of yourself, to one side of the choices
    const dressing = cafe.panel === 'look';
    if (dressing) {
      view.eyes = false; r.eyes = 0; if (blink.el) blink.el.style.opacity = '0';
      const first = r.mirror === 0; r.mirror = 1;
      r.turn = first ? mirror.turn : THREE.MathUtils.damp(r.turn, mirror.turn, 6, dt); r.near = first ? +mirror.near : THREE.MathUtils.damp(r.near, +mirror.near, 5, dt);
      const lift = player.y + (player.seat ? player.sit * (player.seat.h + 0.025 - 0.5) : 0), yaw = player.heading + r.turn, wide = size.width / size.height, sheet = size.width <= 640; // on a phone the choices come up from below
      target.set(player.x, lift + THREE.MathUtils.lerp(0.9, 1.56, r.near) - player.sit * THREE.MathUtils.lerp(0.2, 0.33, r.near), player.z);
      const away = THREE.MathUtils.lerp(sheet ? 4.4 : portrait ? 4 : 3.1, sheet ? 1.75 : portrait ? 1.6 : 1.15, r.near);
      desired.set(target.x + Math.sin(yaw) * away, target.y + 0.06, target.z + Math.cos(yaw) * away);
      if (cafe.phase === 'inside') { const c = clearDistance(target, desired); if (c < away) desired.sub(target).setLength(Math.max(0.8, c)).add(target); }
      cam.position.copy(desired); cam.lookAt(target);
      const f = 40, h = Math.tan(THREE.MathUtils.degToRad(f / 2)) * desired.distanceTo(target);
      if (sheet) cam.position.y -= h * 0.42; else cam.translateX(h * wide * (portrait ? 0.5 : 0.36));
      if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
      return;
    }
    if (r.mirror) { r.mirror = 0; r.eyes = 0; r.blink = 0; }

    if (cafe.phase !== 'inside') {
      r.eyes = r.lean = r.blink = view.gaze = 0; view.eyes = false; if (blink.el) blink.el.style.opacity = '0';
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
        if (player.seat && r.seat && cafe.firstPerson) { view.goal = player.seat.rot; view.pitch = 0.16; }
        else if (player.seat && r.seat) {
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
      if (cafe.firstPerson !== r.person) { r.person = cafe.firstPerson; if (!cafe.firstPerson) view.pitch = 0.24; else if (player.seat) { view.goal = player.seat.rot; view.pitch = 0.16; } else view.pitch = 0.06; }
      // turn to whoever you are talking to, and back when you are done
      if (cafe.talkingTo !== r.talk) {
        r.talk = cafe.talkingTo;
        if (r.talk) { const w = workers[r.talk]; view.goal = Math.atan2(w.x - player.x, w.z - player.z) + (cafe.firstPerson ? 0 : 0.45); view.pitch = cafe.firstPerson ? 0.02 - player.sit * 0.12 : 0.16; }
        else if (player.seat && cafe.seatId && cafe.firstPerson) { view.goal = player.seat.rot; view.pitch = 0.16; }
      }
      // look up when staff speak to you, and back once she has gone
      if (cafe.service !== r.service) {
        const before = r.service; r.service = cafe.service;
        if (cafe.firstPerson && player.seat && cafe.seatId && !cafe.activity) {
          if (cafe.service === 'asking') { view.goal = Math.atan2(workers[cafe.waiter].x - player.x, workers[cafe.waiter].z - player.z); view.pitch = -0.08; }
          else if (before === 'asking' || (before === 'bringing' && cafe.service === 'free')) { view.goal = player.seat.rot; view.pitch = cafe.service === 'free' ? 0.42 : 0.16; }
        }
      }
      r.gaze = cafe.gazing ? Math.min(1, r.gaze + dt / 1.3) : Math.max(0, r.gaze - dt / 0.9);

      if (cafe.gazing) {
        r.gazeYaw = THREE.MathUtils.clamp(r.gazeYaw + dx * 0.003, -0.75, 0.75);
        r.gazePitch = THREE.MathUtils.clamp(r.gazePitch + dy * 0.002, -0.3, 0.35);
      } else {
        if (dx || dy) view.goal = null;
        view.yaw += dx * 0.0052;
        view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.0038, cafe.firstPerson ? -1.2 : -0.12, cafe.firstPerson ? 1.25 : 1.05);
        if (!cafe.firstPerson) view.dist = THREE.MathUtils.clamp(view.dist + zoom, 1.3, 6.5);
      }
      if (view.goal !== null) { view.yaw = dampAngle(view.yaw, view.goal, 2.4, dt); if (Math.abs(angleDelta(view.yaw, view.goal)) < 0.01) view.goal = null; }
      else if (!cafe.firstPerson && player.mode === 'walking' && player.speed > 0.5 && performance.now() - input.lastLook > 1400) {
        // drift round behind the walker, but never swing if they walk towards the camera
        const d = angleDelta(view.yaw, player.heading);
        if (Math.abs(d) < 2.3) view.yaw += d * (1 - Math.exp(-dt * 0.75));
      }

      target.set(player.x, player.y + THREE.MathUtils.lerp(1.38, 1.02, player.sit), player.z);
      const c = Math.cos(view.pitch);
      desired.set(target.x - Math.sin(view.yaw) * c * view.dist, target.y + Math.sin(view.pitch) * view.dist + 0.1, target.z - Math.cos(view.yaw) * c * view.dist);
      const room = clearDistance(target, desired);
      // pull in at once when blocked, ease back out when clear
      r.dist = room < r.dist ? THREE.MathUtils.damp(r.dist, room, 22, dt) : THREE.MathUtils.damp(r.dist, room, 3.5, dt);
      desired.sub(target).setLength(Math.max(0.55, r.dist)).add(target);
      look.copy(target);

      if (r.gaze > 0) {
        const e = ease(r.gaze), gx = player.seat?.x ?? player.x;
        desired.lerp(probe.set(gx, 1.32, -5.05), e);
        const yaw = Math.PI + r.gazeYaw;
        look.lerp(probe.set(gx + Math.sin(yaw) * 6, 1.32 + 0.05 - r.gazePitch * 6, -5.05 + Math.cos(yaw) * 6), e);
        fov = THREE.MathUtils.lerp(fov, portrait ? 62 : 44, e);
      }
      // through the visitor's own eyes
      // changing view happens behind a blink, so you never see your own body from an odd place
      const want = cafe.firstPerson ? 1 : 0, was = r.eyes;
      if (r.eyes !== want && r.blink <= 0) r.blink = 1;
      if (r.blink > 0) { r.blink = Math.max(0, r.blink - dt / 0.42); if (r.blink <= 0.5) r.eyes = want; if (blink.el) blink.el.style.opacity = String(Math.min(1, (1 - Math.abs(r.blink * 2 - 1)) * 1.8)); }
      view.eyes = r.eyes === 1; view.gaze = r.gaze;
      if (r.eyes > 0 && r.gaze < 1) {
        const e = ease(r.eyes) * (1 - ease(r.gaze)), sit = ease(player.sit);
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (hand.head.y > 0.5 && !calm) r.bob = THREE.MathUtils.damp(r.bob, THREE.MathUtils.clamp(hand.head.y - player.y - 1.53, -0.05, 0.05) * (1 - sit) * 0.45, 14, dt);
        const seatLift = player.seat ? player.seat.h + 0.025 - 0.5 : 0;
        const h = player.y + THREE.MathUtils.lerp(1.6 + r.bob, 1.29 + seatLift, sit), out = THREE.MathUtils.lerp(0.13, 0.15, sit);
        const face = THREE.MathUtils.lerp(view.yaw, view.yaw + angleDelta(view.yaw, player.heading) * 0.7, sit), cp = Math.cos(view.pitch);
        eye.set(player.x + Math.sin(face) * out, h, player.z + Math.cos(face) * out);
        ahead.set(eye.x + Math.sin(view.yaw) * cp * 3, eye.y - Math.sin(view.pitch) * 3, eye.z + Math.cos(view.yaw) * cp * 3);
        desired.lerp(eye, e); look.lerp(ahead, e);
        fov = THREE.MathUtils.lerp(fov, portrait ? 74 : 62, e);
      }
      // lean in over a board game
      r.lean = cafe.activity ? Math.min(1, r.lean + dt / 0.9) : Math.max(0, r.lean - dt / 0.7);
      if (cafe.activity && cafe.seatId) Object.assign(r.board, places.get(cafe.seatId)!);
      if (r.lean > 0) {
        const e = ease(r.lean), short = !portrait && size.height < 480, p = onTable(r.board, 0, portrait ? 0.24 : 0.3), aim = onTable(r.board, 0, short ? 0.075 : 0);
        desired.lerp(eye.set(p.x, r.board.y + (portrait ? 0.72 : short ? 0.56 : 0.5), p.z), e); look.lerp(ahead.set(aim.x, r.board.y, aim.z), e); // on a phone held sideways, keep the board above the caption
        fov = THREE.MathUtils.lerp(fov, portrait ? 50 : 46, e);
      }
      const k = r.eyes === 1 || was !== r.eyes ? 1 : 1 - Math.exp(-dt * 16);
      cam.position.lerp(desired, r.gaze > 0 || r.lean > 0 ? 1 : k);
      cam.lookAt(look);
    }
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}
