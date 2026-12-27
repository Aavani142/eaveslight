import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NEAR } from '../net/protocol';
import { DELAY, readTrack, tracks } from '../net/tracks';
import { useNet } from '../net/useNet';
import { useCafe } from '../state/useCafe';
import { solidAt } from '../systems/collision';
import { tap } from '../systems/input';
import { player } from '../systems/player';
import { angleDelta, dampAngle, ease, view } from '../systems/view';
import { tags } from '../ui/tags';
import { floorHeight } from '../world/plan';
import { seatById, world } from '../world/simulation';
import type { Gesture } from './gestures';
import { loadLook, sameParts, type Person } from './Person';

const RECORDED_SEAT = 0.5, SEEN_FROM = 11;
const v = new THREE.Vector3(), w = new THREE.Vector3(), ball = new THREE.Sphere(new THREE.Vector3(), 1.15), frustum = new THREE.Frustum(), m = new THREE.Matrix4();
/** Where each person's head is on the screen, for name tags and clicks. */
const heads = new Map<number, { x: number; top: number; foot: number; d: number }>();

/** One other visitor, drawn from what the server says about them. */
function Other({ id }: { id: number }) {
  const look = useNet((s) => s.people[id]?.look);
  const [person, setPerson] = useState<Person | null>(null);
  const has = useRef<{ p: Person; look: NonNullable<typeof look> } | null>(null);
  const s = useRef({ walk: 0, turn: 0, y: 0, lag: 0, skip: 0, hidden: false, n: id % 8, fade: 0 });

  useEffect(() => {
    if (!look) return;
    const h = has.current;
    if (h && sameParts(h.look, look)) { h.p.dress!(look); h.look = look; return; }
    let live = true;
    loadLook(look).then((p) => { if (!live) { p.dispose(); return; } has.current?.p.dispose(); has.current = { p, look }; setPerson(p); }, (e) => console.error('Another visitor could not be drawn', e));
    return () => { live = false; };
  }, [look]);
  useEffect(() => () => { has.current?.p.dispose(); has.current = null; heads.delete(id); }, [id]);

  useFrame(({ camera, size }, rawDt) => {
    const t = tracks.get(id), r = s.current, el = tags.get(id);
    if (!t || !person) { if (el) el.style.visibility = 'hidden'; return; }
    const dt = Math.min(rawDt, 0.05), px = t.x, pz = t.z;
    const seat = t.seat ? seatById.get(t.seat) : null, now = performance.now();
    t.sit = THREE.MathUtils.clamp(t.sit + (seat ? dt : -dt) / 0.95, 0, 1);
    const sit = ease(t.sit);
    if (seat) {
      const back = seat.kind === 'armchair' ? -0.12 : -0.05;
      t.x = THREE.MathUtils.lerp(t.from.x, seat.x + Math.sin(seat.rot) * back, sit); t.z = THREE.MathUtils.lerp(t.from.z, seat.z + Math.cos(seat.rot) * back, sit);
      t.h = dampAngle(t.h, seat.rot, 9, dt); r.y = seat.y; r.lag = seat.h + 0.025 - RECORDED_SEAT;
    } else {
      const at = readTrack(t, now - DELAY), k = 1 - Math.exp(-dt * (t.sit > 0 ? 4 : 18));
      t.x += (at.x - t.x) * k; t.z += (at.z - t.z) * k; t.h = dampAngle(t.h, at.h, 12, dt);
      r.y = THREE.MathUtils.damp(r.y, floorHeight(t.x, t.z), 14, dt);
    }
    const moved = Math.hypot(t.x - px, t.z - pz) / Math.max(dt, 1e-3), way = Math.atan2(t.x - px, t.z - pz);
    const speed = seat || t.sit > 0.3 ? 0 : Math.min(moved, 3.2);
    r.walk = THREE.MathUtils.damp(r.walk, THREE.MathUtils.clamp(speed, 0, 1), 9, dt);

    person.root.position.set(t.x, r.y + sit * r.lag, t.z); person.root.rotation.y = t.h;
    v.set(t.x, r.y + 1, t.z);
    const d = v.distanceTo(camera.position);
    ball.center.copy(v); frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const inView = frustum.intersectsSphere(ball), mine = !!useNet.getState().talk?.members.some((q) => q.id === id);
    person.root.visible = inView;
    if (t.gesture) { person.gesture(t.gesture as Gesture); t.gesture = null; }
    // people far off or behind you are moved less often; nobody can tell
    r.skip += dt;
    const every = !inView ? 0.25 : d > 7 ? 1 / 16 : 0;
    if (r.skip >= every) {
      const step = Math.min(r.skip, 0.25); r.skip = 0;
      person.stride = (speed > 0.2 && Math.abs(angleDelta(t.h, way)) > 1.75 ? -1 : 1) * Math.max(0.5, speed / person.walkSpeed);
      person.blend({ stand: (1 - r.walk) * (1 - sit), walk: r.walk * (1 - sit), lounge: sit }, step, 12);
      person.update(step);
      // people talking with you look at you
      const face = Math.atan2(player.x - t.x, player.z - t.z), want = mine && r.walk < 0.3 ? THREE.MathUtils.clamp(angleDelta(t.h, face), -1.1, 1.1) : 0;
      r.turn = THREE.MathUtils.damp(r.turn, want, 4, step); if (Math.abs(r.turn) > 0.01) person.look(r.turn, 0);
    }

    // the name above their head
    const above = 1.84 - sit * 0.34 + (seat ? r.lag * sit : 0);
    w.set(t.x, r.y + above, t.z);
    if (++r.n % 10 === 0) {
      let blocked = false;
      for (let i = 1; i < 14 && !blocked; i++) { v.lerpVectors(camera.position, w, i / 14); blocked = solidAt(v.x, v.y, v.z, 0, world.colliders); }
      r.hidden = blocked;
    }
    const cafe = useCafe.getState(), show = inView && !r.hidden && d < SEEN_FROM && cafe.phase === 'inside' && !cafe.gazing && !cafe.activity;
    r.fade = THREE.MathUtils.damp(r.fade, show ? THREE.MathUtils.clamp((SEEN_FROM - d) / 3, 0, 1) : 0, 9, dt);
    v.copy(w).project(camera);
    const x = (v.x * 0.5 + 0.5) * size.width, top = (-v.y * 0.5 + 0.5) * size.height;
    w.y = r.y; w.project(camera);
    if (inView && v.z < 1) heads.set(id, { x, top, foot: (-w.y * 0.5 + 0.5) * size.height, d }); else heads.delete(id);
    if (el) {
      el.style.visibility = r.fade > 0.02 && v.z < 1 ? 'visible' : 'hidden'; el.style.opacity = r.fade.toFixed(2);
      el.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(70, top).toFixed(1)}px) translate(-50%, -100%)`; el.style.zIndex = String(100 - Math.round(d * 4));
      const b = t.bubble && t.bubble.until > now ? t.bubble.text : '', say = el.firstElementChild as HTMLElement;
      if (say.textContent !== b) say.textContent = b;
    }
  });
  return person ? <primitive object={person.root} /> : null;
}

/** Everyone else in the room, and which of them you are close to. */
export function Others() {
  const ids = useNet((s) => s.people), n = useRef(0);
  useEffect(() => {
    tap.on = (x, y) => {
      if (useCafe.getState().phase !== 'inside' || useCafe.getState().activity) return false;
      let best = 0, near = Infinity;
      for (const [id, h] of heads) { const half = Math.max(24, (h.foot - h.top) * 0.17); if (Math.abs(h.x - x) < half && y > h.top - 10 && y < h.foot && h.d < near && h.d < 9) { best = id; near = h.d; } }
      if (!best) return false;
      useNet.setState({ card: best }); if (document.pointerLockElement) document.exitPointerLock();
      return true;
    };
    return () => { tap.on = null; };
  }, []);
  useFrame(() => {
    if (++n.current % 8) return;
    const { people, close, talk } = useNet.getState(), cafe = useCafe.getState();
    let best: number | null = null, score = Infinity;
    if (cafe.phase === 'inside' && !cafe.activity && !cafe.gazing) for (const [id, t] of tracks) {
      const dx = t.x - player.x, dz = t.z - player.z, d = Math.hypot(dx, dz);
      if (d > NEAR - 0.1 || !people[id]?.here || talk?.members.some((q) => q.id === id)) continue;
      const off = Math.abs(angleDelta(cafe.firstPerson ? view.yaw : player.heading, Math.atan2(dx, dz)));
      if (off > 1.3 && d > 0.6) continue;
      const k = d + off * 0.8; if (k < score) { score = k; best = id; }
    }
    if (best !== close) useNet.setState({ close: best });
  });
  return <>{Object.keys(ids).map((id) => <Other key={id} id={Number(id)} />)}</>;
}
