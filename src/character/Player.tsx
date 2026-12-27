import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { world } from '../world/simulation';
import { floorHeight } from '../world/plan';
import { spots } from '../world/layout';
import { useCafe } from '../state/useCafe';
import { player, PLAYER_RADIUS } from '../systems/player';
import { moveCircle } from '../systems/collision';
import { moveIntent } from '../systems/input';
import { pickInteraction } from '../systems/interactions';
import { barista, server, tickService } from '../systems/service';
import { whoIsClose, type Worker } from '../systems/staff';
import { angleDelta, dampAngle, ease, view } from '../systems/view';
import { cafeAudio } from '../audio/engine';
import { hand } from '../world/hand';
import { useCast } from './cast';
import type { Person } from './Person';

const WALK = 1.6, BRISK = 2.7;
const arrival = [{ x: 0.1, z: 7.6 }, { x: 0, z: 6.4 }, { x: spots.spawn.x, z: spots.spawn.z }];
const v = new THREE.Vector3(), along = new THREE.Vector3(), palm = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** Seat heights differ; the seated movements were recorded on a chair this high. */
const RECORDED_SEAT = 0.5;

/** The visitor: reads input, moves through the room, sits, stands and animates. */
export function Player() {
  const person = useCast((s) => s.visitor);
  const s = useRef({ vx: 0, vz: 0, walk: 0, foot: 0, leg: 0, wait: 0, back: 1 });

  useFrame((_, rawDt) => {
    if (!person) return;
    const dt = Math.min(rawDt, 0.05), r = s.current, cafe = useCafe.getState();
    const eyes = cafe.phase === 'inside' && cafe.firstPerson;
    let tx = 0, tz = 0;

    if (cafe.phase === 'entering') {
      // walk in from the lane on our own feet
      r.wait += dt;
      const goal = arrival[r.leg];
      if (!goal) { r.leg = 0; r.wait = 0; r.vx = r.vz = 0; cafe.setPhase('inside'); view.yaw = Math.PI; view.goal = null; if (cafe.firstPerson) view.pitch = 0.06; }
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
    if (player.mode === 'seated' && !cafe.panel && !cafe.activity && cafe.phase === 'inside') {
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
      const moving = Math.hypot(tx, tz) > 0.1, way = Math.atan2(tx, tz);
      if (eyes) {
        // the body follows your eyes; stepping back or sideways keeps you facing the same way
        const off = moving ? angleDelta(view.yaw, way) : 0, behind = Math.abs(off) > 1.75;
        r.back = moving && behind ? -1 : 1;
        const lead = behind ? angleDelta(0, off + Math.PI) : off;
        if (moving || Math.abs(angleDelta(player.heading, view.yaw)) > 0.7) player.heading = dampAngle(player.heading, view.yaw + lead * 0.6, 9, dt);
      } else {
        r.back = 1;
        if (moving) player.heading = dampAngle(player.heading, way, 10, dt);
      }
      player.y = THREE.MathUtils.damp(player.y, floorHeight(player.x, player.z), 14, dt);
      player.sit = 0;
    } else if (player.seat) {
      const seat = player.seat, rate = dt / 0.95;
      r.vx = r.vz = 0; player.speed = 0;
      if (player.mode === 'sitting-down') { player.sit = Math.min(1, player.sit + rate); if (player.sit === 1) player.mode = 'seated'; }
      if (player.mode === 'standing-up') { player.sit = Math.max(0, player.sit - rate); }
      const e = ease(player.sit), back = seat.kind === 'armchair' ? -0.12 : -0.05;
      player.x = THREE.MathUtils.lerp(player.stand.x, seat.x + Math.sin(seat.rot) * back, e);
      player.z = THREE.MathUtils.lerp(player.stand.z, seat.z + Math.cos(seat.rot) * back, e);
      player.y = seat.y;
      player.heading = dampAngle(player.heading, seat.rot, 9, dt);
      if (player.mode === 'standing-up' && player.sit === 0) { player.mode = 'walking'; player.seat = null; }
    }

    const sit = ease(player.sit);
    r.walk = THREE.MathUtils.damp(r.walk, THREE.MathUtils.clamp(player.speed / 1.0, 0, 1), 10, dt);
    person.stride = r.back * Math.max(0.5, player.speed / person.walkSpeed);
    person.blend({ stand: (1 - r.walk) * (1 - sit), walk: r.walk * (1 - sit), lounge: sit }, dt, 14);
    person.root.position.set(player.x, player.y + (player.seat ? sit * (player.seat.h + 0.025 - RECORDED_SEAT) : 0), player.z);
    person.root.rotation.y = player.heading;
    if (cafe.phase === 'outside') player.heading = cafe.panel === 'look' ? 0 : Math.PI;
    person.showHead(!view.eyes);
    person.root.visible = cafe.panel === 'look' || (!cafe.gazing && !(eyes && view.gaze > 0));
    person.update(dt);
    // whatever is being sipped or eaten brings the hand with it
    if (hand.weight > 0) {
      const h = player.heading, w = ease(hand.weight);
      along.set(Math.sin(h) * 0.55 + Math.cos(h) * 0.83, 0.1, Math.cos(h) * 0.55 - Math.sin(h) * 0.83).normalize();
      palm.crossVectors(up, along);
      person.reach('R', v.copy(hand.at).addScaledVector(along, -0.085).addScaledVector(palm, -0.055), w);
      person.hold('R', along, up, 0.95, w);
    }
    if (eyes) person.headPosition(hand.head);

    const foot = Math.floor(person.stridePhase * 2);
    if (foot !== r.foot) { r.foot = foot; if (player.speed > 0.4) cafeAudio.footstep(player.y > 0.1, player.z > 6.3); }

    if (cafe.phase === 'inside' && player.mode === 'walking') cafe.setNear(pickInteraction(player, eyes ? view.yaw : player.heading)?.id ?? null);
  });

  return person ? <primitive object={person.root} /> : null;
}

function drive(p: Person, w: Worker, dt: number, t: number, turn: { y: number; walk: number; work: number; carry: number }) {
  p.root.position.set(w.x, w.y, w.z); p.root.rotation.y = w.heading;
  turn.walk = THREE.MathUtils.damp(turn.walk, THREE.MathUtils.clamp(w.speed / 1.0, 0, 1), 10, dt);
  p.stride = Math.max(0.6, w.speed / p.walkSpeed);
  const speaking = w.manner === 'talk' || performance.now() - w.spoke < 2600;
  p.blend({ walk: turn.walk, talk: speaking ? 1 - turn.walk : 0, stand: speaking ? 0 : 1 - turn.walk }, dt, 5);
  p.update(dt);
  // meet the visitor's eyes when they are near
  const dx = player.x - w.x, dz = player.z - w.z, d = Math.hypot(dx, dz), near = d < 3.6 && w.speed < 0.3 && w.manner !== 'work';
  const want = near ? THREE.MathUtils.clamp(angleDelta(w.heading, Math.atan2(dx, dz)), -1.1, 1.1) : 0;
  turn.y = THREE.MathUtils.damp(turn.y, want, 3.5, dt);
  p.look(turn.y, near ? 0.32 * player.sit * Math.min(1, 1.2 / Math.max(d, 0.6)) : w.manner === 'work' ? 0.35 : 0);

  const local = (x: number, y: number, z: number) => v.set(x, y, z).applyAxisAngle(up, w.heading).add(p.root.position);
  turn.carry = THREE.MathUtils.damp(turn.carry, w.carrying ? 1 : 0, 7, dt);
  p.reach('R', local(-0.15, 1.035, 0.3), turn.carry); p.reach('L', local(0.15, 1.035, 0.3), turn.carry);
  // palms up, under the tray
  if (turn.carry > 0.01) { along.set(Math.sin(w.heading), 0, Math.cos(w.heading)); palm.crossVectors(up, along); p.hold('L', along, palm, 0.15, turn.carry); p.hold('R', along, palm.negate(), 0.15, turn.carry); }
  turn.work = THREE.MathUtils.damp(turn.work, w.manner === 'work' ? 1 : 0, 4, dt);
  p.reach('R', local(-0.16 + Math.sin(t * 1.7) * 0.05, 1.32 + Math.sin(t * 2.3) * 0.05, 0.4), turn.work); p.reach('L', local(0.18, 1.2 + Math.sin(t * 1.3) * 0.03, 0.38), turn.work);
}
/** The two people who work here. */
export function Staff() {
  const { server: tables, barista: bar } = useCast();
  const a = useRef({ y: 0, walk: 0, work: 0, carry: 0 }), b = useRef({ y: 0, walk: 0, work: 0, carry: 0 });
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    tickService(dt);
    const cafe = useCafe.getState();
    if (!cafe.panel) { const close = cafe.phase === 'inside' && player.mode !== 'scripted' ? whoIsClose(player) : null; if (close !== cafe.close) useCafe.setState({ close }); }
    if (tables) drive(tables, server, dt, clock.elapsedTime, a.current);
    if (bar) drive(bar, barista, dt, clock.elapsedTime + 4, b.current);
  });
  return <>{tables && <primitive object={tables.root} />}{bar && <primitive object={bar.root} />}</>;
}
