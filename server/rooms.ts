import type { Server, Socket } from 'socket.io';
import { gestures } from '../src/character/gestures';
import { timeOrder } from '../src/config/timeOfDay';
import { BEAT, HALL, LIMITS, NEAR, OUT_OF_EARSHOT, presences, roomCode, TALK_SIZE, tidy, type Answer, type Arrival, type Card, type Mood, type RoomInfo, type Step, type Talk, type Thread, type ToBrowser, type ToServer, type Visitor } from '../src/net/protocol';
import { overlaps, type Point } from '../src/systems/collision';
import { findStandPoint } from '../src/systems/seating';
import { spots } from '../src/world/layout';
import { room as walls } from '../src/world/plan';
import { seatById, world } from '../src/world/simulation';
import type { Db, RoomRow } from './db';
import { limiter } from './limits';

export interface Ticket { user: number; session: string }
type Sock = Socket<ToServer, ToBrowser, Record<string, never>, Ticket>;
export type Io = Server<ToServer, ToBrowser, Record<string, never>, Ticket>;

const RADIUS = 0.22;
/** Faster than anyone can walk, with some slack for uneven connections: metres a second, and metres saved up at most. */
const TOP_SPEED = 3.3, SAVED_UP = 1.8;
/** How far from a chair you can be and still sit in it. A little more than the browser asks for. */
const REACH = 1.6;
const ASK_LASTS = 30_000;
export const HALL_NAME = 'The front room';

interface Person extends Visitor { sock: Sock | null; room: Room; budget: number; movedAt: number; dirty: boolean; gone?: NodeJS.Timeout; talk: Conversation | null; lastText: string; lastTextAt: number }
interface Conversation { id: string; members: Set<Person> }
interface Room { row: RoomRow; people: Map<number, Person>; seats: Map<string, number>; mood: Mood }

const round = (v: number) => Math.round(v * 1000) / 1000;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const no = (error: string) => ({ ok: false as const, error });
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Can someone who was at `from` be at `to`? Walls and furniture are as solid here as in the browser. */
export function canStep(from: Point, to: Point, budget: number) {
  const d = far(from, to);
  if (d > budget) return false;
  if (to.x < walls.x0 || to.x > walls.x1 || to.z < walls.z0 || to.z > walls.z1) return false;
  if (overlaps(to.x, to.z, RADIUS - 0.04, world.colliders)) return false;
  for (let i = 1, n = Math.ceil(d / 0.15); i < n; i++) if (overlaps(from.x + ((to.x - from.x) * i) / n, from.z + ((to.z - from.z) * i) / n, 0.02, world.colliders)) return false;
  return true;
}

/** Who is where. The only place that decides who sits in which chair and who can hear whom. */
export function openRooms(io: Io, db: Db, { grace = 8000 } = {}) {
  const rooms = new Map<string, Room>(), live = new Map<number, Person>(), asks = new Map<string, number>();
  const talkRate = limiter(5, 1500), askRate = limiter(4, 8000), signRate = limiter(4, 1500), moodRate = limiter(6, 2000), sitRate = limiter(8, 400), lookUp = limiter(30, 500), wrongCode = limiter(10, 20_000);
  const limits = [talkRate, askRate, signRate, moodRate, sitRate, lookUp, wrongCode];
  let talks = 0;
  if (!db.room(HALL)) db.addRoom(HALL, HALL_NAME, 'public', 12, null);

  const open = (row: RoomRow) => { let r = rooms.get(row.code); if (!r) rooms.set(row.code, (r = { row, people: new Map(), seats: new Map(), mood: { time: 'dusk', raining: true, music: false } })); return r; };
  const info = (row: RoomRow): RoomInfo => ({ code: row.code, name: row.name, kind: row.kind, capacity: row.capacity, count: rooms.get(row.code)?.people.size ?? 0 });
  /** The first public room with a free place; opens another when they are all full. */
  const publicRoom = () => {
    const all = db.publicRooms(), free = all.find((r) => info(r).count < r.capacity);
    return free ?? db.addRoom(`HALL${all.length + 1}`, `${HALL_NAME} ${all.length + 1}`, 'public', all[0].capacity, null);
  };

  const shown = (p: Person): Visitor => ({ id: p.id, username: p.username, name: p.name, status: p.status, presence: p.presence, look: p.look, x: p.x, z: p.z, h: p.h, speed: p.speed, seat: p.seat, stand: p.stand, here: p.here });
  const others = (p: Person) => [...p.room.people.values()].filter((o) => o !== p);
  const tell = <E extends keyof ToBrowser>(to: Iterable<Person>, ev: E, ...args: Parameters<ToBrowser[E]>) => { for (const o of to) (o.sock as Socket | null)?.emit(ev as string, ...args); };

  const spawn = (r: Room) => {
    const s = spots.spawn, taken = [...r.people.values()];
    for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0.8, 0.8], [-0.8, 0.8], [1.6, 0.4], [-1.6, 0.4], [0, 1.6], [0.8, 1.6], [-0.8, 1.6]]) {
      const at = { x: s.x + dx, z: s.z + dz };
      if (!overlaps(at.x, at.z, RADIUS, world.colliders) && taken.every((o) => far(o, at) > 0.6)) return at;
    }
    return { x: s.x, z: s.z };
  };

  const describe = (c: Conversation): Talk => ({ id: c.id, members: [...c.members].map((m) => ({ id: m.id, name: m.name })) });
  function quit(p: Person, why?: string) {
    const c = p.talk; if (!c) return;
    c.members.delete(p); p.talk = null; tell([p], 'talking', null, why);
    if (c.members.size < 2) { for (const m of c.members) { m.talk = null; tell([m], 'talking', null, `${p.name} has left the conversation.`); } c.members.clear(); }
    else tell(c.members, 'talking', describe(c), `${p.name} has left the conversation.`);
  }
  const forget = (id: number) => { for (const k of asks.keys()) if (k.startsWith(`${id}>`) || k.endsWith(`>${id}`)) asks.delete(k); };

  function remove(p: Person) {
    clearTimeout(p.gone);
    if (live.get(p.id) !== p) return;
    quit(p); forget(p.id);
    p.room.people.delete(p.id); if (p.seat) p.room.seats.delete(p.seat);
    live.delete(p.id); db.exit(p.id); db.seen(p.id);
    tell(p.room.people.values(), 'left', p.id);
    p.sock = null;
    if (!p.room.people.size) rooms.delete(p.room.row.code);
  }

  function arrive(sock: Sock, code: string): Answer<{ arrival: Arrival }> {
    const user = sock.data.user, was = live.get(user), acct = db.account(user);
    if (!acct) return no('That account no longer exists.');
    let row: RoomRow | undefined;
    if (code === HALL) row = was?.sock !== sock && was?.room.row.kind === 'public' ? was.room.row : publicRoom();
    else {
      if (wrongCode.empty(user)) return no('Too many wrong codes. Wait a minute, then try again.');
      row = db.room(code);
      if (!row) { wrongCode.take(user); return no('No room has that code. Check it with whoever sent it.'); }
    }
    let r = open(row), p = was;
    // the same person in another window: the newest one is the one that counts
    if (was?.sock && was.sock !== sock) { const old = was.sock; was.sock = null; old.emit('elsewhere'); old.disconnect(true); }
    if (was && was.room === r) { clearTimeout(was.gone); was.sock = sock; was.here = true; was.budget = SAVED_UP; tell(others(was), 'away', { id: user, here: true }); }
    else {
      if (r.people.size >= row.capacity) return no(`${row.name} is full. Try again in a little while.`);
      if (was) { remove(was); r = open(row); }
      const at = spawn(r);
      p = { id: user, username: acct.username, name: acct.name, status: acct.status, presence: acct.presence, look: acct.look, ...at, h: spots.spawn.rot, speed: 0, seat: null, stand: null, here: true, sock, room: r, budget: SAVED_UP, movedAt: Date.now(), dirty: false, talk: null, lastText: '', lastTextAt: 0 };
      r.people.set(user, p); live.set(user, p); db.enter(row.id, user);
      tell(others(p), 'arrived', shown(p));
    }
    const me = p!;
    return { ok: true, arrival: { you: user, room: info(row), people: others(me).map(shown), lines: db.recent(row.id, user), mood: r.mood, at: { x: me.x, z: me.z, h: me.h, seat: me.seat, stand: me.stand } } };
  }

  /** Letters are for people who have agreed to talk at least once and have not blocked each other. */
  const mayWrite = (a: number, b: number) => a !== b && db.know(a, b) && !db.apart(a, b);

  function join(asker: Person, other: Person): string | null {
    if (asker.talk && asker.talk === other.talk) return null;
    const c = asker.talk ?? other.talk, joiner = asker.talk ? other : asker;
    if (c) {
      if (c.members.size >= TALK_SIZE) return 'That conversation is already full.';
      for (const m of c.members) if (db.apart(m.id, joiner.id)) return 'You cannot join that conversation.';
    }
    if (joiner.talk) quit(joiner);
    const t = c ?? { id: String(++talks), members: new Set([asker, other]) };
    t.members.add(joiner); for (const m of t.members) m.talk = t;
    tell(t.members, 'talking', describe(t), c ? `${joiner.name} has joined.` : undefined);
    return null;
  }

  io.on('connection', (sock) => {
    const user = sock.data.user;
    const me = () => { const p = live.get(user); return p?.sock === sock ? p : null; };
    /** Runs a handler for someone who is inside, and answers sensibly whatever arrives. */
    const inside = <Q>(f: (p: Person, q: Q) => Answer<never> | object) => (q: Q, ack: unknown) => {
      const reply = typeof ack === 'function' ? (ack as (a: unknown) => void) : () => undefined;
      const p = me(); if (!p) { reply(no('You are not in a room.')); return; }
      try { const a = f(p, (q ?? {}) as Q); reply({ ok: true, ...a }); } catch (e) { console.error('Room request failed', e); reply(no('Something went wrong. Try again.')); }
    };
    const on = sock.on.bind(sock) as (ev: string, f: (...a: never[]) => void) => void;

    on('join', (q: { code: string }, ack: (a: unknown) => void) => {
      if (typeof ack !== 'function') return;
      const code = roomCode(q?.code); if (!code) { ack(no('That is not a room code. They look like K7QM4X.')); return; }
      try { ack(arrive(sock, code)); } catch (e) { console.error('Could not join', e); ack(no('Something went wrong. Try again.')); }
    });
    on('leave', (ack: unknown) => { const p = me(); if (p) remove(p); if (typeof ack === 'function') ack({ ok: true }); });
    on('disconnect', () => {
      const p = me(); if (!p) return;
      // a dropped connection keeps your chair for a few seconds
      p.sock = null; p.here = false; p.speed = 0; p.dirty = false;
      tell(others(p), 'away', { id: p.id, here: false });
      p.gone = setTimeout(() => remove(p), grace);
    });

    on('move', (s: unknown) => {
      const p = me(); if (!p || p.seat || !Array.isArray(s) || s.length !== 4 || !s.every(num)) return;
      const now = Date.now(), to = { x: s[0] as number, z: s[1] as number };
      p.budget = Math.min(SAVED_UP, p.budget + ((now - p.movedAt) / 1000) * TOP_SPEED); p.movedAt = now;
      if (!canStep(p, to, p.budget)) { sock.emit('put', { x: p.x, z: p.z, h: p.h }); return; }
      p.budget -= far(p, to);
      Object.assign(p, { x: round(to.x), z: round(to.z), h: round(Math.atan2(Math.sin(s[2] as number), Math.cos(s[2] as number))), speed: Math.min(TOP_SPEED, Math.max(0, round(s[3] as number))), dirty: true });
    });
    on('sit', inside<{ seat: string }>((p, q) => {
      const seat = seatById.get(String(q.seat));
      if (!seat) return no('There is no such chair.');
      if (p.seat === seat.id && p.stand) return { stand: p.stand };
      if (p.seat) return no('You are already sitting down.');
      if (!sitRate.take(user)) return no('Slow down a little.');
      if (p.room.seats.has(seat.id)) return no('Somebody is sitting there.');
      if (far(p, seat) > REACH) return no('You are too far from that chair.');
      const stand = findStandPoint(seat, RADIUS, world.colliders, p);
      if (!stand) return no('There is no way into that chair.');
      p.room.seats.set(seat.id, p.id); p.seat = seat.id; p.stand = stand; p.h = seat.rot; p.speed = 0; p.dirty = false; p.x = seat.x; p.z = seat.z;
      tell(others(p), 'sat', { id: p.id, seat: seat.id, stand });
      return { stand };
    }));
    on('rise', (ack: unknown) => inside((p) => {
      if (!p.seat || !p.stand) return {};
      p.room.seats.delete(p.seat); p.x = p.stand.x; p.z = p.stand.z; p.seat = p.stand = null; p.budget = SAVED_UP; p.movedAt = Date.now();
      tell(others(p), 'rose', { id: p.id, x: p.x, z: p.z });
      return {};
    })(null, ack));
    on('gesture', inside<never>((p, g) => { if (gestures.includes(g) && signRate.take(user)) tell(others(p), 'gestured', { id: p.id, g }); return {}; }));
    on('mood', inside<Partial<Mood>>((p, m) => {
      if (!moodRate.take(user)) return {};
      const now = p.room.mood;
      p.room.mood = { time: timeOrder.includes(m.time!) ? m.time! : now.time, raining: typeof m.raining === 'boolean' ? m.raining : now.raining, music: typeof m.music === 'boolean' ? m.music : now.music };
      tell(others(p), 'mood', p.room.mood); return {};
    }));
    on('presence', inside<Visitor['presence']>((p, v) => { if (Object.hasOwn(presences, v as string) && moodRate.take(user)) { p.presence = v; db.setPresence(user, v); tell(others(p), 'changed', shown(p)); } return {}; }));

    /** Checks and cleans something about to be said. */
    const words = (p: Person, text: unknown): { text: string } | { ok: false; error: string } => {
      const t = tidy(text, LIMITS.message, true);
      if (t === null) return no(`Keep it under ${LIMITS.message} characters.`);
      if (!t) return no('Write something first.');
      if (t === p.lastText && Date.now() - p.lastTextAt < 20_000) return no('You just said that.');
      if (!talkRate.take(user)) return no('Too many messages at once. Wait a few seconds.');
      p.lastText = t; p.lastTextAt = Date.now();
      return { text: t };
    };
    on('say', inside<{ text: string }>((p, q) => {
      const w = words(p, q.text); if (!('text' in w)) return w;
      const m = db.say(p.room.row.id, p.id, w.text), line = { ...m, from: p.id, name: p.name, text: w.text };
      tell([...p.room.people.values()].filter((o) => o === p || !db.apart(o.id, p.id)), 'said', line);
      return {};
    }));
    on('talk', inside<{ text: string }>((p, q) => {
      if (!p.talk) return no('You are not in a conversation.');
      const w = words(p, q.text); if (!('text' in w)) return w;
      tell(p.talk.members, 'heard', { id: Date.now() * 100 + Math.floor(Math.random() * 100), at: Date.now(), from: p.id, name: p.name, text: w.text });
      return {};
    }));
    on('hush', (ack: unknown) => inside((p) => { quit(p); return {}; })(null, ack));

    on('card', inside<{ id: number }>((p, q) => {
      if (!lookUp.take(user)) return no('Slow down a little.');
      const id = Number(q.id), there = p.room.people.get(id), known = db.know(user, id);
      const a = there || known ? db.account(id) : null;
      if (!a) return no('They are not here any more.');
      const hidden = db.hasBlocked(id, user);
      const c: Card = { id, username: a.username, name: a.name, presence: a.presence, status: hidden ? '' : a.status, bio: hidden ? '' : a.bio, interests: hidden ? [] : a.interests, known, blocked: db.hasBlocked(user, id), takesRequests: a.takesRequests && !hidden };
      return { card: c };
    }));

    on('ask', inside<{ to: number }>((p, q) => {
      const o = p.room.people.get(Number(q.to));
      if (!o || o === p || !o.here) return no('They are not here any more.');
      if (p.talk && p.talk === o.talk) return no('You are already talking.');
      if (db.hasBlocked(user, o.id)) return no(`You have blocked ${o.name}. Unblock them first.`);
      if (far(p, o) > NEAR) return no('Move a little closer first.');
      if (o.presence === 'dnd') return no(`${o.name} does not want to be disturbed.`);
      // someone who has blocked you and someone who takes no requests look the same from outside
      if (!db.account(o.id)?.takesRequests || db.hasBlocked(o.id, user)) return no(`${o.name} is keeping to themselves just now.`);
      const back = `${o.id}>${p.id}`;
      if ((asks.get(back) ?? 0) > Date.now()) { asks.delete(back); const e = join(o, p); if (e) return no(e); db.meet(p.id, o.id); return {}; }
      if ((asks.get(`${p.id}>${o.id}`) ?? 0) > Date.now()) return no(`${o.name} has not answered yet.`);
      if (!askRate.take(user)) return no('You have asked a lot of people. Wait a moment.');
      asks.set(`${p.id}>${o.id}`, Date.now() + ASK_LASTS);
      tell([o], 'asked', { from: p.id, name: p.name });
      return {};
    }));
    on('answer', inside<{ from: number; yes: boolean }>((p, q) => {
      const key = `${Number(q.from)}>${p.id}`, o = p.room.people.get(Number(q.from)), waiting = (asks.get(key) ?? 0) > Date.now();
      asks.delete(key);
      if (!waiting || !o || db.apart(p.id, o.id)) return no('They are no longer asking.');
      if (!q.yes) { tell([o], 'declined', { by: p.id, name: p.name }); return {}; }
      if (far(p, o) > OUT_OF_EARSHOT) return no(`${o.name} has walked away.`);
      const e = join(o, p); if (e) return no(e);
      db.meet(p.id, o.id); return {};
    }));

    on('threads', (ack: unknown) => inside(() => {
      const list: Thread[] = db.threads(user).map((t) => ({ with: { id: t.id, name: t.name, username: t.username }, last: t.last, at: t.at, unread: t.unread, open: mayWrite(user, t.id) }));
      for (const k of db.known(user)) if (!list.some((t) => t.with.id === k.id) && !db.apart(user, k.id)) list.push({ with: { id: k.id, name: k.name, username: k.username }, last: '', at: k.since, unread: 0, open: true });
      return { threads: list };
    })(null, ack));
    on('letters', inside<{ with: number }>((_, q) => {
      const other = Number(q.with), all = db.letters(user, other);
      if (all.length) db.readUpTo(user, other, all[all.length - 1].id);
      return { letters: all.map((l) => ({ id: l.id, mine: l.sender_id === user, text: l.body, at: l.created_at })) };
    }));
    on('write', inside<{ to: number; text: string }>((p, q) => {
      const to = Number(q.to);
      if (!mayWrite(user, to)) return no('You can only write to people you have talked with here, and who still want to hear from you.');
      const w = words(p, q.text); if (!('text' in w)) return w;
      const m = db.write(user, to, w.text);
      const o = live.get(to); if (o) tell([o], 'letter', { from: user, name: p.name, letter: { ...m, mine: false, text: w.text } });
      return { letter: { ...m, mine: true, text: w.text } };
    }));
  });

  let beat = 0;
  const heart = setInterval(() => {
    beat++;
    for (const r of rooms.values()) {
      const moved: Step[] = [];
      for (const p of r.people.values()) if (p.dirty) { p.dirty = false; moved.push([p.id, p.x, p.z, p.h, p.speed]); }
      if (moved.length) for (const o of r.people.values()) { const news = moved.filter((m) => m[0] !== o.id); if (!news.length || !o.sock) continue; if (news.some((m) => m[4] === 0)) o.sock.emit('steps', news); else o.sock.volatile.emit('steps', news); /* a stop must arrive; a stride may be skipped */ }
    }
    if (beat % 12) return;
    // conversations are for people standing or sitting together
    const checked = new Set<Conversation>();
    for (const p of live.values()) if (p.talk && !checked.has(p.talk)) {
      checked.add(p.talk);
      for (const m of [...p.talk.members]) if (m.talk && ![...m.talk.members].some((o) => o !== m && far(o, m) < OUT_OF_EARSHOT)) quit(m, 'You walked out of earshot.');
    }
    const now = Date.now(); for (const [k, until] of asks) if (until < now) asks.delete(k);
  }, BEAT);

  return {
    info, publicCount: () => db.publicRooms().reduce((n, r) => n + info(r).count, 0),
    /** Their profile or clothes changed: show everyone in the room. */
    refresh: (id: number) => { const p = live.get(id), a = p && db.account(id); if (!p || !a) return; Object.assign(p, { name: a.name, status: a.status, presence: a.presence, look: a.look }); tell(others(p), 'changed', shown(p)); if (p.talk) tell(p.talk.members, 'talking', describe(p.talk)); },
    /** One has blocked the other: end anything between them. */
    part: (a: number, b: number) => { asks.delete(`${a}>${b}`); asks.delete(`${b}>${a}`); const p = live.get(a), o = live.get(b); if (p?.talk && p.talk === o?.talk) quit(p); },
    /** A session ended or an account closed. */
    drop: (user: number, which: (session: string) => boolean = () => true) => { for (const s of io.sockets.sockets.values()) if (s.data.user === user && which(s.data.session)) { const p = live.get(user); if (p?.sock === s) remove(p); s.disconnect(true); } const p = live.get(user); if (p && !p.sock) remove(p); },
    roomIdOf: (user: number) => live.get(user)?.room.row.id ?? null,
    close: () => { clearInterval(heart); for (const l of limits) l.stop(); for (const p of [...live.values()]) remove(p); },
  };
}
export type Rooms = ReturnType<typeof openRooms>;
