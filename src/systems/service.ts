import { dishById, sayOrder } from '../config/menu';
import { staff } from '../config/people';
import { cafeAudio } from '../audio/engine';
import { useCafe } from '../state/useCafe';
import { useTable } from '../state/useTable';
import { spots } from '../world/layout';
import { floorHeight } from '../world/plan';
import { seatById } from '../world/simulation';
import type { Point } from './collision';
import { floor, places, servePoints } from './places';
import { player } from './player';
import { posts, resetWorkers, waiterOf, workers, type Worker } from './staff';
import { angleDelta, dampAngle } from './view';

export const { server, barista } = workers;
/** Whoever has the tray in their hands. */
export const carrier = () => (barista.carrying ? barista : server);

const PACE = 1.55;
type Script = Generator<void, void, void>;
let script: Script | null = null, order: string[] | null = null, dismissed = false, step = 0;

const cafe = () => useCafe.getState();
const set = (service: ReturnType<typeof cafe>['service']) => useCafe.setState({ service });
const facing = (w: Point, p: Point) => Math.atan2(p.x - w.x, p.z - w.z);

function* wait(seconds: number): Script { for (let t = 0; t < seconds; t += step) yield; }
function* go(w: Worker, to: Point, face: number): Script {
  w.path = floor.route(w, to) ?? [to]; w.face = null;
  while (w.path.length) yield;
  w.face = face;
  while (Math.abs(angleDelta(w.heading, face)) > 0.15) yield;
}
/** Over to the visitor, take the order, make it, and bring it. Whoever is behind the bar does all of it for the bar seats. */
function* serve(seatId: string, already: string[] | null): Script {
  const id = waiterOf(seatId), w = workers[id], who = staff[id].label, bar = id === 'barista';
  const seat = seatById.get(seatId)!, place = places.get(seatId)!, at = servePoints.get(seatId)!;
  const stillHere = () => cafe().seatId === seatId;
  const home = () => go(w, posts[id], posts[id].rot);
  order = already; dismissed = false;
  if (!order) {
    yield* go(w, at, facing(at, seat));
    if (!stillHere()) { cafe().say(who, 'No hurry. Call me when you are settled.'); set('free'); yield* home(); return; }
    set('asking'); w.manner = 'talk';
    cafe().say(who, bar ? 'Right. What can I get you?' : 'Hello. What can I bring you?');
    if (!cafe().activity && !cafe().panel) cafe().openPanel('menu');
    for (let t = 0; !order && !dismissed && stillHere(); t += step) { if (t > 3) w.manner = 'stand'; yield; }
    if (cafe().panel === 'menu') cafe().openPanel(null);
    if (!order) { cafe().say(who, 'Of course. Take your time.'); set('free'); w.manner = 'stand'; yield* home(); return; }
  }
  useTable.getState().clearEmpties(seatId);
  const dishes: string[] = order, said = sayOrder(dishes);
  set('making'); w.manner = 'talk';
  cafe().say(who, `${said[0].toUpperCase()}${said.slice(1)}. ${bar ? 'I am on it.' : 'Coming right up.'}`);
  yield* wait(bar ? 1.2 : 2.4); w.manner = 'stand';
  if (bar) { yield* brew(dishes, seatId); yield* go(barista, spots.collect, Math.PI / 2); }
  else {
    const collect = go(server, spots.collect, Math.PI / 2);
    // the barista hears it as soon as the order sets off, and starts at once
    const make = brew(dishes, seatId);
    for (let a = false, b = false; !a || !b;) { if (!a) a = !!collect.next().done; if (!b) b = !!make.next().done; yield; }
  }
  yield* wait(0.5);
  useTable.getState().move('bar', 'tray'); w.carrying = true; cafeAudio.clink();
  set('bringing');
  yield* go(w, at, facing(at, place));
  yield* wait(0.5);
  useTable.getState().move('tray', 'table'); w.carrying = false; cafeAudio.clink();
  cafe().say(who, stillHere() ? `Here you are: ${said}. Enjoy.` : 'I will leave this here for you.');
  set('free'); w.manner = 'talk'; yield* wait(1.8); w.manner = 'stand';
  yield* home();
}

function* brew(dishes: string[], seatId: string): Script {
  yield* wait(1.5);
  yield* go(barista, spots.machine, Math.PI / 2);
  barista.manner = 'work';
  for (const id of dishes) {
    const d = dishById.get(id)!;
    if (d.kind === 'drink') cafeAudio.brew(d.prep);
    yield* wait(d.prep);
    useTable.getState().add(seatId, [id]); cafeAudio.clink();
  }
  barista.manner = 'stand';
  barista.path = floor.route(barista, spots.barista) ?? []; barista.face = spots.barista.rot;
}

/** Ask whoever looks after this seat to come over. With an order already given, they get straight on with it. */
export function callServer(already: string[] | null = null) {
  const s = cafe();
  if (!s.seatId || s.service !== 'free') return;
  useCafe.setState({ service: already ? 'making' : 'coming', waiter: waiterOf(s.seatId) }); s.openPanel(null);
  script = serve(s.seatId, already);
}
export function placeOrder(dishes: string[]) { if (cafe().service === 'asking' && dishes.length) order = dishes; }
export function dismissServer() { if (cafe().service === 'asking') dismissed = true; }

function move(w: Worker, dt: number, talking: boolean) {
  const goal = w.path[0];
  let pace = 0;
  if (talking) w.heading = dampAngle(w.heading, facing(w, player), 5, dt); // nobody walks off in the middle of a chat
  else if (goal) {
    const dx = goal.x - w.x, dz = goal.z - w.z, d = Math.hypot(dx, dz), dir = Math.atan2(dx, dz);
    w.heading = dampAngle(w.heading, dir, 9, dt);
    // slow for corners, and stop short of a visitor in the way
    const turn = Math.max(0.15, Math.cos(angleDelta(w.heading, dir)));
    const px = player.x - w.x, pz = player.z - w.z, pd = Math.hypot(px, pz);
    const blocked = player.mode === 'walking' && pd < 0.62 && (px * dx + pz * dz) / (pd * d || 1) > 0.4;
    pace = blocked ? 0 : PACE * turn * (w.path.length === 1 ? Math.min(1, 0.35 + d) : 1);
    const s = Math.min(d, pace * dt);
    if (d > 1e-4) { w.x += (dx / d) * s; w.z += (dz / d) * s; }
    if (d - s < 0.05) w.path.shift();
  } else if (w.face !== null) w.heading = dampAngle(w.heading, w.face, 6, dt);
  w.speed += (pace - w.speed) * (1 - Math.exp(-dt * 9));
  w.y += (floorHeight(w.x, w.z) - w.y) * (1 - Math.exp(-dt * 12));
}

export function tickService(dt: number) {
  if (cafe().phase !== 'inside') { if (script || useTable.getState().items.length) resetService(); return; }
  step = dt;
  if (script?.next().done) script = null;
  const t = cafe().talkingTo;
  move(server, dt, t === 'server'); move(barista, dt, t === 'barista');
}
export function resetService() {
  script = null; order = null;
  resetWorkers();
  useTable.getState().reset(); set('free');
}
