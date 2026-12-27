import { create } from 'zustand';
import { cafeAudio } from '../audio/engine';
import { useCast } from '../character/cast';
import { gestures, type Gesture } from '../character/gestures';
import { isLook, randomLook, type Look } from '../config/avatar';
import { useCafe } from '../state/useCafe';
import { player, PLAYER_RADIUS } from '../systems/player';
import { findStandPoint } from '../systems/seating';
import { releaseMouse } from '../systems/input';
import { angleDelta, view } from '../systems/view';
import { link, occupied } from './link';
import { seatById, world } from '../world/simulation';
import { BEAT, BUNDLE, HALL, KNOCK, REPORT, roomCode, type Arrival, type Card, type Letter, type Line, type Me, type News, type Presence, type Request, type RoomInfo, type Steps, type Talk, type Thread, type Visitor } from './protocol';
import { standable } from './standable';
import { ask, configured, every, lastWord, openLine, signedIn, signOut, type Wire } from './supabase';
import { addSteps, DELAY, settle, startTrack, tracks, type Track } from './tracks';

export { ask };

export type Tab = 'room' | 'near' | 'letters';
interface NetState {
  /** undefined until we have asked, null when signed out */
  me: Me | null | undefined;
  /** true when this copy of the café has no Supabase project behind it, or it cannot be reached */
  alone: boolean;
  inside: number;
  rooms: RoomInfo[];
  /** the room asked for by an invitation link */
  invited: string | null;
  status: 'off' | 'joining' | 'on' | 'lost';
  problem: string;
  room: RoomInfo | null;
  people: Record<number, Visitor>;
  lines: Line[];
  talk: Talk | null;
  heard: Line[];
  asks: { from: number; name: string; at: number }[];
  threads: Thread[] | null;
  reading: number | null;
  letters: Letter[] | null;
  unread: { room: number; near: number };
  chat: Tab | null;
  /** whose profile card is open, and who is near enough to talk to */
  card: number | null;
  close: number | null;
  gestures: boolean;
  notice: { text: string; at: number } | null;
}
export const useNet = create<NetState>(() => ({
  me: undefined, alone: false, inside: 0, rooms: [], invited: typeof location === 'undefined' ? null : roomCode(new URLSearchParams(location.search).get('room')),
  status: 'off', problem: '', room: null, people: {}, lines: [], talk: null, heard: [], asks: [], threads: null, reading: null, letters: null, unread: { room: 0, near: 0 }, chat: null, card: null, close: null, gestures: false, notice: null,
}));
const get = useNet.getState, set = useNet.setState;
export const notify = (text: string) => set({ notice: { text, at: performance.now() } });

/* ---- accounts ---- */
/** Ask for something and get it, or an error in words that can be shown. */
export async function api<T = object>(what: Request, q?: unknown): Promise<T> {
  const a = await ask<T>(what, q);
  if (a.ok) return a;
  if (a.out === 'account' && get().me) set({ me: null });
  throw new Error(a.error);
}
const signIn = (r: { me: Me; rooms: RoomInfo[] }) => { set({ me: r.me, rooms: r.rooms }); useCafe.getState().setLook(r.me.look); };
export async function whoAmI() {
  if (!configured) { set({ alone: true, me: null }); return; }
  const v = await ask<{ me: Me | null; rooms: RoomInfo[]; inside: number }>('me');
  // with nobody to ask, the café is still open for one
  if (!v.ok) { set({ alone: true, me: null }); return; }
  set({ inside: v.inside, alone: false }); if (v.me) signIn({ me: v.me, rooms: v.rooms }); else set({ me: null, rooms: [] });
}
const introduce = async () => { if (!(await signedIn())) throw new Error('The café cannot be reached just now. Try again in a minute.'); };
export const signUp = async (username: string, password: string, name: string) => { await introduce(); signIn(await api('sign_up', { username, password, name, look: useCafe.getState().look })); };
export const logIn = async (username: string, password: string) => { await introduce(); signIn(await api('log_in', { username, password })); };
export async function logOut() { leaveRoom(); await ask('log_out'); await signOut(); forgetEverything(); if (useCafe.getState().phase === 'inside') useCafe.getState().leave(); }
export async function closeAccount(password: string) { await api('close_account', { password }); leaveRoom(); await signOut(); forgetEverything(); if (useCafe.getState().phase === 'inside') useCafe.getState().leave(); }
const forgetEverything = () => set({ me: null, rooms: [], threads: null, letters: null, reading: null });
export async function saveMe(change: Partial<Omit<Me, 'id' | 'username'>>) { const { me } = await api<{ me: Me }>('save_me', change); set({ me }); }
export const saveLook = (look: Look) => saveMe({ look });
export async function refreshRooms() { const r = await api<{ rooms: RoomInfo[]; inside: number }>('me'); set({ rooms: r.rooms, inside: r.inside }); }

/* ---- the room ---- */
/** The same, showing any refusal as a notice. */
async function tryTo<T = object>(what: Request, q?: unknown) { const a = await ask<T>(what, q); if (!a.ok) notify(a.error); return a; }

const person = (id: number, change: Partial<Visitor>) => set((s) => (s.people[id] ? { people: { ...s.people, [id]: { ...s.people[id], ...change } } } : {}));
const bubble = (l: Line) => { const t = tracks.get(l.from); if (t) t.bubble = { text: l.text, until: performance.now() + Math.min(12_000, 3500 + l.text.length * 65) }; };
const keep = (list: Line[], l: Line) => [...list, l].slice(-120);

let line: Wire | null = null, sender: ReturnType<typeof setInterval> | undefined, stopKnocking: (() => void) | null = null, coming = 0;
/** News that arrives while the room is still being described waits until it has been. */
let waiting: { ev: string; r: number; a: unknown[] }[] | null = null;
/** Steps you have taken but not sent, and what the others and the database last heard. */
const mine = { n: 0, path: [] as [number, number, number, number][], x: NaN, z: NaN, h: NaN, moving: false, bundled: 0, reported: 0 };
const whereabouts = (speed = 0) => [player.x, player.z, player.heading, speed, ++mine.n];
/** Never draw a look this browser does not have. */
const drawable = (v: Visitor): Visitor => (isLook(v.look) ? v : { ...v, look: plain });
const plain = randomLook(() => 0);

function settleIn(a: Arrival) {
  tracks.clear(); occupied.clear();
  a.people = a.people.map(drawable);
  for (const v of a.people) { startTrack(v); if (v.seat) occupied.add(v.seat); }
  set({ room: a.room, people: Object.fromEntries(a.people.map((v) => [v.id, v])), lines: a.lines, status: 'on', problem: '', talk: null, asks: [], card: null, close: null });
  useCafe.setState({ time: a.mood.time, raining: a.mood.raining, musicOn: a.mood.music });
  line?.walkAs(a.pass); line?.follow(a.people); Object.assign(mine, { path: [], x: NaN, moving: false });
  const missed = waiting ?? []; waiting = null; for (const m of missed) hear(m.ev, m.r, m.a);
}
/** After a short break in the connection, agree with the others about where you are. */
function agree(at: Arrival['at']) {
  const c = useCafe.getState();
  if (at.seat && at.seat === c.seatId) return;
  if (at.seat) { void ask('rise'); if (at.stand) Object.assign(player, { x: at.stand.x, z: at.stand.z }); return; }
  if (c.seatId || player.seat) { Object.assign(player, { mode: 'walking', seat: null, sit: 0 }); useCafe.setState({ seatId: null, gazing: false, activity: null }); }
  Object.assign(player, { x: at.x, z: at.z });
}

const later = (id: number, f: (t: Track) => void) => { const t = tracks.get(id); if (t) setTimeout(() => { if (tracks.get(id) === t) f(t); }, DELAY - 150); };
const news: News = {
  arrived: (n) => { if (get().people[n.id]) return; const v = drawable(n); startTrack(v, true); line?.follow([...Object.values(get().people), v]); set((q) => ({ people: { ...q.people, [v.id]: v }, room: q.room && { ...q.room, count: Object.keys(q.people).length + 2 } })); notify(`${v.name} has come in.`); },
  left: (id) => {
    const v = get().people[id]; tracks.delete(id); if (v?.seat) occupied.delete(v.seat);
    set((q) => { const people = { ...q.people }; delete people[id]; return { people, asks: q.asks.filter((a) => a.from !== id), card: q.card === id ? null : q.card, close: q.close === id ? null : q.close, room: q.room && { ...q.room, count: Object.keys(people).length + 1 } }; });
    line?.follow(Object.values(get().people)); if (v) notify(`${v.name} has left.`);
  },
  away: ({ id, here }) => person(id, { here }),
  // their steps normally got here first; this settles it if any went missing
  stood: ({ id, x, z, h, n }) => { const t = tracks.get(id), l = t?.buf[t.buf.length - 1]; if (t && l && n >= t.n && Math.hypot(l.x - x, l.z - z) > 0.02) addSteps(t, { n: Math.max(n, t.n + 1), t: performance.now() - (Number.isFinite(t.skew) ? t.skew : 0), s: [[0, x, z, h]] }); },
  // people are drawn a little in the past, so they sit down when they are seen to reach the chair
  sat: ({ id, seat, stand }) => { occupied.add(seat); person(id, { seat, stand }); later(id, (t) => { if (get().people[id]?.seat !== seat) return; t.seat = seat; t.from = { x: t.x, z: t.z }; t.stand = stand; settle(t, stand.x, stand.z); }); },
  rose: ({ id, x, z }) => { const t = tracks.get(id), was = get().people[id]?.seat; if (t) { t.stand = t.from = { x, z }; t.seat = null; settle(t, x, z); } if (was) occupied.delete(was); person(id, { seat: null, stand: null }); },
  gestured: ({ id, g }) => { const t = tracks.get(id); if (t && gestures.includes(g)) t.gesture = g; },
  changed: (v) => { const { name, status, presence, look } = drawable(v); person(v.id, { name, status, presence, look }); },
  mood: (m) => useCafe.setState({ time: m.time, raining: m.raining, musicOn: m.music }),
  said: (l) => { if (get().lines.some((o) => o.id === l.id)) return; bubble(l); set((q) => ({ lines: keep(q.lines, l), unread: q.chat === 'room' || l.from === q.me?.id ? q.unread : { ...q.unread, room: q.unread.room + 1 } })); },
  heard: (l) => { bubble(l); set((q) => ({ heard: keep(q.heard, l), unread: q.chat === 'near' || l.from === q.me?.id ? q.unread : { ...q.unread, near: q.unread.near + 1 } })); },
  asked: (a) => { cafeAudio.clink(); set((q) => ({ asks: [...q.asks.filter((o) => o.from !== a.from), { ...a, at: Date.now() }] })); setTimeout(() => set((q) => ({ asks: q.asks.filter((o) => Date.now() - o.at < 29_500) })), 30_000); },
  declined: ({ name }) => notify(`${name} would rather not talk just now.`),
  talking: (t, why) => {
    const before = get().talk;
    set((q) => ({ talk: t, heard: t && before?.id === t.id ? q.heard : t ? [] : q.heard, asks: t ? q.asks.filter((a) => !t.members.some((m) => m.id === a.from)) : q.asks, unread: t ? q.unread : { ...q.unread, near: 0 }, chat: t && !before ? 'near' : !t && q.chat === 'near' ? null : q.chat }));
    if (t && !before) releaseMouse();
    if (why) notify(why);
  },
  letter: ({ from, name }) => {
    if (get().chat === 'letters' && get().reading === from) { void readLetters(from, true); return; }
    cafeAudio.clink(); notify(`A letter from ${name}.`); void loadThreads();
  },
  elsewhere: () => { leaveRoom(false); set({ problem: 'You came in from another window or device, so this one has stepped outside.' }); useCafe.getState().leave(); },
};
function hear(ev: string, r: number, a: unknown[]) {
  if (!Object.hasOwn(news, ev)) return;
  if (waiting && ev !== 'elsewhere') { waiting.push({ ev, r, a }); return; }
  if (r === get().room?.id) (news[ev as keyof News] as (...a: unknown[]) => void)(...a);
}
/** Steps come from other browsers, not from the database, so look at them before using them. */
function follow(id: number, q: Steps) {
  const t = tracks.get(id); if (!t || !Array.isArray(q?.s) || q.s.length > 20 || !Number.isFinite(q.t) || !Number.isInteger(q.n)) return;
  const s = q.s.filter((p) => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite) && p[0] >= 0 && p[0] < 5000 && standable(p[1], p[2]));
  if (s.length) addSteps(t, { ...q, s });
}

/** The line has gone quiet: keep the room on screen, and walk back in before the chair is given away. */
async function lost() {
  if (get().status !== 'on') return;
  set({ status: 'lost', talk: null }); const turn = ++coming;
  while (turn === coming && get().status === 'lost') {
    const code = get().room!.code, e = await connect();
    if (turn !== coming) return;
    if (!e) {
      waiting = []; const a = await ask<{ arrival: Arrival }>('join', { code });
      if (turn !== coming) return;
      if (a.ok) { const talked = get().heard; settleIn(a.arrival); set({ heard: talked }); agree(a.arrival.at); return; }
      if (a.out || !a.lost) { leaveRoom(); set({ problem: a.error }); useCafe.getState().leave(); if (a.out === 'account') void whoAmI(); return; }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}
async function connect(): Promise<string | null> {
  line?.close(); line = null;
  const l = await openLine({ hear, follow, lost: () => { if (line === l) void lost(); } });
  if (typeof l === 'string') return l;
  line = l; return null;
}

/** One moment of walking: note it, tell the others twice a second, and the database once. */
function stride() {
  if (get().status !== 'on' || useCafe.getState().phase !== 'inside' || player.mode !== 'walking') return;
  const now = performance.now(), stopped = player.speed < 0.05, d = Math.hypot(player.x - mine.x, player.z - mine.z), turned = Math.abs(angleDelta(mine.h, player.heading));
  if (Number.isNaN(mine.x) || d > 0.004 || turned > 0.03) { Object.assign(mine, { x: player.x, z: player.z, h: player.heading }); if (!mine.path.length && !mine.moving) mine.bundled = now - BUNDLE + BEAT * 2; mine.moving = true; mine.path.push([now, player.x, player.z, player.heading]); }
  const halt = stopped && mine.moving && d <= 0.004 && turned <= 0.03;
  if (mine.path.length && (halt || now - mine.bundled >= BUNDLE)) { line?.walk({ n: ++mine.n, t: now, s: mine.path.map(([t, x, z, h]) => [Math.round(now - t), +x.toFixed(3), +z.toFixed(3), +h.toFixed(3)]) }); mine.path = []; mine.bundled = now; }
  if (halt || (mine.moving && now - mine.reported >= REPORT)) {
    mine.reported = now; if (halt) mine.moving = false;
    void ask<{ put?: { x: number; z: number } }>('step', { at: whereabouts(halt ? 0 : player.speed) }).then((a) => { if (a.ok && a.put && player.mode === 'walking') Object.assign(player, { x: a.put.x, z: a.put.z }); });
  }
}

/** Take a place in a room. Resolves to true once you have been let in. */
export async function joinRoom(code: string = HALL): Promise<boolean> {
  if (get().status === 'joining') return false;
  const before = get().status, turn = ++coming; set({ status: 'joining', problem: '' });
  const stay = (problem: string) => { waiting = null; set({ status: before === 'on' ? 'on' : 'off', problem }); if (before !== 'on') { line?.close(); line = null; } return false; };
  if (!line) { const e = await connect(); if (turn !== coming) return false; if (e) return stay(e); }
  waiting = []; const a = await ask<{ arrival: Arrival }>('join', { code });
  if (turn !== coming) return false;
  if (!a.ok) { const missed = waiting ?? []; stay(a.error); if (before === 'on') for (const m of missed) hear(m.ev, m.r, m.a); if (a.out === 'account') set({ me: null }); return false; }
  settleIn(a.arrival); set({ heard: [], unread: { room: 0, near: 0 }, threads: null }); void loadThreads();
  link.at = a.arrival.at;
  if (a.arrival.at.seat) { void ask('rise'); if (a.arrival.at.stand) link.at = { ...a.arrival.at.stand, h: a.arrival.at.h }; }
  link.sit = async (id) => { const seat = seatById.get(id)!, r = await tryTo<{ stand: { x: number; z: number } }>('sit', { seat: id, stand: findStandPoint(seat, PLAYER_RADIUS, world.colliders, player), at: whereabouts() }); if (r.ok) mine.moving = false; return r.ok ? r.stand : null; };
  link.rise = () => void ask('rise');
  link.leave = leaveRoom;
  link.mood = (m) => void ask('mood', m);
  clearInterval(sender); sender = setInterval(stride, BEAT);
  stopKnocking?.(); stopKnocking = every(KNOCK, async () => { if (get().status !== 'on') return; const turn = coming, k = await ask('beat'); if (!k.ok && turn === coming) void lost(); });
  return true;
}
/** Walk from one room into another without going outside. */
export async function goTo(code: string) {
  const c = useCafe.getState();
  if (c.phase !== 'inside') { set({ invited: code }); c.openPanel(null); return comeIn(); }
  const ok = await joinRoom(code);
  if (ok) { useCafe.setState({ panel: null, seatId: null, gazing: false, activity: null }); c.setPhase('inside'); view.yaw = Math.PI; view.goal = null; notify(`You are in ${get().room!.name}.`); }
  return ok;
}
export async function comeIn() {
  if (get().me && !(await joinRoom(get().invited ?? HALL))) return false;
  useCafe.getState().enter(); return true;
}
export function leaveRoom(tell = true) {
  coming++; clearInterval(sender); stopKnocking?.(); stopKnocking = null; waiting = null;
  if (line) { line.close(); line = null; if (tell) void ask('leave'); }
  Object.assign(link, { sit: null, rise: null, leave: null, mood: null, at: null });
  tracks.clear(); occupied.clear();
  set({ status: 'off', room: null, people: {}, lines: [], heard: [], talk: null, asks: [], card: null, close: null, chat: null, gestures: false, letters: null, reading: null });
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (line) { lastWord('leave'); leaveRoom(false); } });

export const sayAloud = (text: string) => ask('say', { text });
export const sayNearby = (text: string) => ask('talk', { text });
export const askToTalk = async (id: number) => { const n = get().people[id]?.name; const a = await tryTo('ask', { to: id }); if (a.ok && !get().talk?.members.some((m) => m.id === id)) notify(`You asked ${n} to talk.`); };
export const answerAsk = async (from: number, yes: boolean) => { set((q) => ({ asks: q.asks.filter((a) => a.from !== from) })); await tryTo('answer', { from, yes }); };
export const endTalk = () => void tryTo('hush');
export const lookAt = (id: number) => ask<{ card: Card }>('card', { id });
export async function loadThreads() { const a = await ask<{ threads: Thread[] }>('threads'); if (a.ok) set({ threads: a.threads }); }
export async function readLetters(id: number | null, again = false) { set(again ? {} : { reading: id, letters: null }); if (id === null) return; const a = await tryTo<{ letters: Letter[] }>('letters', { with: id }); if (a.ok && get().reading === id) set({ letters: a.letters }); void loadThreads(); }
export async function writeLetter(to: number, text: string) { const a = await ask<{ letter: Letter }>('write', { to, text }); if (a.ok) { set((q) => (q.reading === to ? { letters: [...(q.letters ?? []), a.letter] } : {})); void loadThreads(); } return a; }
export function openChat(chat: Tab | null) {
  if (chat) releaseMouse();
  set((q) => ({ chat, gestures: false, unread: { room: chat === 'room' ? 0 : q.unread.room, near: chat === 'near' ? 0 : q.unread.near } }));
  if (chat === 'letters') void loadThreads();
}
export function makeGesture(g: Gesture) { useCast.getState().visitor?.gesture(g); if (get().status === 'on') void ask('gesture', g); set({ gestures: false }); }
export async function setPresence(p: Presence) { const me = get().me; if (!me) return; set({ me: { ...me, presence: p } }); if (get().status === 'on') await tryTo('presence', p); else await saveMe({ presence: p }).catch((e: Error) => notify(e.message)); }
export async function block(id: number, on: boolean) { if (on) { await api('block', { id }); set((q) => ({ lines: q.lines.filter((l) => l.from !== id), heard: q.heard.filter((l) => l.from !== id), asks: q.asks.filter((a) => a.from !== id) })); const t = tracks.get(id); if (t) t.bubble = null; } else await api('unblock', { id }); void loadThreads(); }
/** Close whatever is open on top of the room. True if there was something. */
export function putAway() { const s = get(); if (!s.gestures && s.card === null && !s.chat) return false; set({ gestures: false, card: null, ...(s.gestures || s.card !== null ? {} : { chat: null }) }); return true; }
