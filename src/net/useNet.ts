import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { cafeAudio } from '../audio/engine';
import { useCast } from '../character/cast';
import type { Gesture } from '../character/gestures';
import type { Look } from '../config/avatar';
import { useCafe } from '../state/useCafe';
import { player } from '../systems/player';
import { releaseMouse } from '../systems/input';
import { angleDelta, view } from '../systems/view';
import { link, occupied } from './link';
import { BEAT, HALL, roomCode, type Answer, type Arrival, type Line, type Me, type Presence, type RoomInfo, type Talk, type Thread, type Letter, type ToBrowser, type ToServer, type Visitor } from './protocol';
import { addStep, settle, startTrack, tracks } from './tracks';

export type Tab = 'room' | 'near' | 'letters';
interface NetState {
  /** undefined until we have asked, null when signed out */
  me: Me | null | undefined;
  /** true when this copy of the café has no server behind it */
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

/* ---- accounts, over HTTP ---- */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${path}`, { method, credentials: 'same-origin', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('The café cannot be reached. Check your connection.'); }
  if (!r.headers.get('content-type')?.includes('json')) throw new Error('The café cannot be reached just now.');
  const v = (await r.json()) as T & { error?: string };
  if (r.status === 401 && get().me) { set({ me: null }); }
  if (!r.ok) throw new Error(v.error ?? 'Something went wrong. Try again.');
  return v;
}
const signIn = (r: { me: Me; rooms: RoomInfo[] }) => { set({ me: r.me, rooms: r.rooms }); useCafe.getState().setLook(r.me.look); };
export async function whoAmI() {
  try {
    const r = await fetch('/api/me', { credentials: 'same-origin' });
    if (!r.headers.get('content-type')?.includes('json')) { set({ alone: true, me: null }); return; }
    const v = (await r.json()) as { me: Me | null; rooms: RoomInfo[]; inside: number };
    set({ inside: v.inside, alone: false }); if (v.me) signIn({ me: v.me, rooms: v.rooms }); else set({ me: null, rooms: [] });
  } catch { set({ alone: true, me: null }); }
}
export const signUp = async (username: string, password: string, name: string) => signIn(await api('POST', '/signup', { username, password, name, look: useCafe.getState().look }));
export const logIn = async (username: string, password: string) => signIn(await api('POST', '/login', { username, password }));
export async function logOut() { leaveRoom(); await api('POST', '/logout', {}).catch(() => undefined); forgetEverything(); if (useCafe.getState().phase === 'inside') useCafe.getState().leave(); }
export async function closeAccount(password: string) { await api('DELETE', '/me', { password }); leaveRoom(); forgetEverything(); if (useCafe.getState().phase === 'inside') useCafe.getState().leave(); }
const forgetEverything = () => set({ me: null, rooms: [], threads: null, letters: null, reading: null });
export async function saveMe(change: Partial<Omit<Me, 'id' | 'username'>>) { const { me } = await api<{ me: Me }>('PATCH', '/me', change); set({ me }); }
export const saveLook = (look: Look) => saveMe({ look });
export async function refreshRooms() { const r = await api<{ rooms: RoomInfo[]; inside: number }>('GET', '/me'); set({ rooms: r.rooms, inside: r.inside }); }

/* ---- the room, over a socket ---- */
let sock: Socket<ToBrowser, ToServer> | null = null, sender: ReturnType<typeof setInterval> | undefined;
const sent = { x: 0, z: 0, h: 0, speed: 0 };

/** Ask the server something. Always resolves, even if the connection is gone. */
export async function ask<T = object>(ev: keyof ToServer, q?: unknown): Promise<Answer<T>> {
  if (!sock?.connected) return { ok: false, error: 'You are not connected just now.' };
  try { return (await (sock.timeout(8000) as unknown as { emitWithAck: (ev: string, ...a: unknown[]) => Promise<Answer<T>> }).emitWithAck(ev, ...(q === undefined ? [] : [q]))); }
  catch { return { ok: false, error: 'The café did not answer. Try again.' }; }
}
/** The same, showing any refusal as a notice. */
async function tryTo<T = object>(ev: keyof ToServer, q?: unknown) { const a = await ask<T>(ev, q); if (!a.ok) notify(a.error); return a; }

const person = (id: number, change: Partial<Visitor>) => set((s) => (s.people[id] ? { people: { ...s.people, [id]: { ...s.people[id], ...change } } } : {}));
const bubble = (l: Line) => { const t = tracks.get(l.from); if (t) t.bubble = { text: l.text, until: performance.now() + Math.min(12_000, 3500 + l.text.length * 65) }; };
const keep = (list: Line[], l: Line) => [...list, l].slice(-120);

function settleIn(a: Arrival) {
  tracks.clear(); occupied.clear();
  for (const v of a.people) { startTrack(v); if (v.seat) occupied.add(v.seat); }
  set({ room: a.room, people: Object.fromEntries(a.people.map((v) => [v.id, v])), lines: a.lines, status: 'on', problem: '', talk: null, asks: [], card: null, close: null });
  useCafe.setState({ time: a.mood.time, raining: a.mood.raining, musicOn: a.mood.music });
}
/** After a short break in the connection, agree with the server about where you are. */
function agree(at: Arrival['at']) {
  const c = useCafe.getState();
  if (at.seat && at.seat === c.seatId) return;
  if (at.seat) { void ask('rise'); if (at.stand) Object.assign(player, { x: at.stand.x, z: at.stand.z }); return; }
  if (c.seatId || player.seat) { Object.assign(player, { mode: 'walking', seat: null, sit: 0 }); useCafe.setState({ seatId: null, gazing: false, activity: null }); }
  Object.assign(player, { x: at.x, z: at.z });
}

function connect(): Promise<string | null> {
  if (sock) { sock.removeAllListeners(); sock.disconnect(); }
  const s: Socket<ToBrowser, ToServer> = (sock = io({ transports: ['websocket', 'polling'], reconnectionDelay: 400, reconnectionDelayMax: 3000, withCredentials: true }));
  s.on('arrived', (v) => { startTrack(v, true); set((q) => ({ people: { ...q.people, [v.id]: v }, room: q.room && { ...q.room, count: Object.keys(q.people).length + 2 } })); notify(`${v.name} has come in.`); });
  s.on('left', (id) => {
    const v = get().people[id]; tracks.delete(id); if (v?.seat) occupied.delete(v.seat);
    set((q) => { const people = { ...q.people }; delete people[id]; return { people, asks: q.asks.filter((a) => a.from !== id), card: q.card === id ? null : q.card, close: q.close === id ? null : q.close, room: q.room && { ...q.room, count: Object.keys(people).length + 1 } }; });
    if (v) notify(`${v.name} has left.`);
  });
  s.on('away', ({ id, here }) => person(id, { here }));
  s.on('steps', (list) => { for (const [id, x, z, h] of list) { const t = tracks.get(id); if (t) addStep(t, x, z, h); } });
  s.on('sat', ({ id, seat, stand }) => { const t = tracks.get(id); if (t) { t.seat = seat; t.from = { x: t.x, z: t.z }; t.stand = stand; settle(t, stand.x, stand.z); } occupied.add(seat); person(id, { seat, stand }); });
  s.on('rose', ({ id, x, z }) => { const t = tracks.get(id), was = get().people[id]?.seat; if (t) { t.stand = t.from = { x, z }; t.seat = null; settle(t, x, z); } if (was) occupied.delete(was); person(id, { seat: null, stand: null }); });
  s.on('put', ({ x, z }) => { if (player.mode === 'walking') Object.assign(player, { x, z }); });
  s.on('gestured', ({ id, g }) => { const t = tracks.get(id); if (t) t.gesture = g; });
  s.on('changed', ({ id, name, status, presence, look }) => person(id, { name, status, presence, look }));
  s.on('mood', (m) => useCafe.setState({ time: m.time, raining: m.raining, musicOn: m.music }));
  s.on('said', (l) => { bubble(l); set((q) => ({ lines: keep(q.lines, l), unread: q.chat === 'room' || l.from === q.me?.id ? q.unread : { ...q.unread, room: q.unread.room + 1 } })); });
  s.on('heard', (l) => { bubble(l); set((q) => ({ heard: keep(q.heard, l), unread: q.chat === 'near' || l.from === q.me?.id ? q.unread : { ...q.unread, near: q.unread.near + 1 } })); });
  s.on('asked', (a) => { cafeAudio.clink(); set((q) => ({ asks: [...q.asks.filter((o) => o.from !== a.from), { ...a, at: Date.now() }] })); setTimeout(() => set((q) => ({ asks: q.asks.filter((o) => Date.now() - o.at < 29_500) })), 30_000); });
  s.on('declined', ({ name }) => notify(`${name} would rather not talk just now.`));
  s.on('talking', (t, why) => {
    const before = get().talk;
    set((q) => ({ talk: t, heard: t && before?.id === t.id ? q.heard : t ? [] : q.heard, asks: t ? q.asks.filter((a) => !t.members.some((m) => m.id === a.from)) : q.asks, unread: t ? q.unread : { ...q.unread, near: 0 }, chat: t && !before ? 'near' : !t && q.chat === 'near' ? null : q.chat }));
    if (t && !before) releaseMouse();
    if (why) notify(why);
  });
  s.on('letter', ({ from, name, letter }) => {
    if (get().chat === 'letters' && get().reading === from) { set((q) => ({ letters: [...(q.letters ?? []), letter] })); void ask('letters', { with: from }); }
    else { cafeAudio.clink(); notify(`A letter from ${name}.`); }
    void loadThreads();
  });
  s.on('elsewhere', () => { leaveRoom(); set({ problem: 'You came in from another window or device, so this one has stepped outside.' }); useCafe.getState().leave(); });
  s.on('disconnect', (why) => { if (sock === s && why !== 'io client disconnect' && get().room) set({ status: 'lost', talk: null }); if (why === 'io server disconnect' && sock === s) { leaveRoom(); useCafe.getState().leave(); void whoAmI(); } });
  // a dropped connection comes back by itself; walk back in before the chair is given away
  s.on('connect', async () => {
    const room = get().room; if (!room || get().status !== 'lost') return;
    const a = await ask<{ arrival: Arrival }>('join', { code: room.code });
    if (a.ok) { const talked = get().heard; settleIn(a.arrival); set({ heard: talked }); agree(a.arrival.at); }
    else { leaveRoom(); set({ problem: a.error }); useCafe.getState().leave(); }
  });
  return new Promise((done) => {
    const t = setTimeout(() => done('The café cannot be reached. Check your connection.'), 9000);
    s.once('connect', () => { clearTimeout(t); done(null); });
    s.on('connect_error', (e) => { if (e.message !== 'signed-out') return; clearTimeout(t); s.disconnect(); set({ me: null }); done('Log in again to come in.'); });
  });
}

/** Take a place in a room. Resolves to true once the server has let you in. */
export async function joinRoom(code: string = HALL): Promise<boolean> {
  if (get().status === 'joining') return false;
  const before = get().status; set({ status: 'joining', problem: '' });
  if (!sock?.connected) { const e = await connect(); if (e) { sock?.disconnect(); sock = null; set({ status: 'off', problem: e }); return false; } }
  const a = await ask<{ arrival: Arrival }>('join', { code });
  if (!a.ok) { set({ status: before === 'on' ? 'on' : 'off', problem: a.error }); if (before !== 'on') { sock?.disconnect(); sock = null; } return false; }
  settleIn(a.arrival); set({ heard: [], unread: { room: 0, near: 0 }, threads: null }); void loadThreads();
  link.at = a.arrival.at;
  if (a.arrival.at.seat) { void ask('rise'); if (a.arrival.at.stand) link.at = { ...a.arrival.at.stand, h: a.arrival.at.h }; }
  link.sit = async (seat) => { const r = await tryTo<{ stand: { x: number; z: number } }>('sit', { seat }); return r.ok ? r.stand : null; };
  link.rise = () => void ask('rise');
  link.leave = leaveRoom;
  link.mood = (m) => sock?.emit('mood', m);
  clearInterval(sender); Object.assign(sent, { x: NaN });
  sender = setInterval(() => {
    if (!sock?.connected || get().status !== 'on' || useCafe.getState().phase !== 'inside' || player.mode !== 'walking') return;
    const stopped = player.speed < 0.05, d = Math.hypot(player.x - sent.x, player.z - sent.z), t = Math.abs(angleDelta(sent.h, player.heading));
    if (d < 0.004 && t < 0.03 && !(stopped && sent.speed > 0)) return;
    Object.assign(sent, { x: player.x, z: player.z, h: player.heading, speed: stopped ? 0 : player.speed });
    const step: [number, number, number, number] = [sent.x, sent.z, sent.h, sent.speed];
    // a missed stride does not matter, where you stopped does
    if (stopped) sock.emit('move', step); else sock.volatile.emit('move', step);
  }, BEAT);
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
export function leaveRoom() {
  clearInterval(sender);
  if (sock) { const s = sock; sock = null; s.emit('leave'); s.removeAllListeners(); s.disconnect(); }
  Object.assign(link, { sit: null, rise: null, leave: null, mood: null, at: null });
  tracks.clear(); occupied.clear();
  set({ status: 'off', room: null, people: {}, lines: [], heard: [], talk: null, asks: [], card: null, close: null, chat: null, gestures: false, letters: null, reading: null });
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => leaveRoom());

export const sayAloud = (text: string) => ask('say', { text });
export const sayNearby = (text: string) => ask('talk', { text });
export const askToTalk = async (id: number) => { const n = get().people[id]?.name; const a = await tryTo('ask', { to: id }); if (a.ok && !get().talk?.members.some((m) => m.id === id)) notify(`You asked ${n} to talk.`); };
export const answerAsk = async (from: number, yes: boolean) => { set((q) => ({ asks: q.asks.filter((a) => a.from !== from) })); await tryTo('answer', { from, yes }); };
export const endTalk = () => void tryTo('hush');
export const lookAt = (id: number) => ask<{ card: import('./protocol').Card }>('card', { id });
export async function loadThreads() { const a = await ask<{ threads: Thread[] }>('threads'); if (a.ok) set({ threads: a.threads }); }
export async function readLetters(id: number | null) { set({ reading: id, letters: null }); if (id === null) return; const a = await tryTo<{ letters: Letter[] }>('letters', { with: id }); if (a.ok && get().reading === id) set({ letters: a.letters }); void loadThreads(); }
export async function writeLetter(to: number, text: string) { const a = await ask<{ letter: Letter }>('write', { to, text }); if (a.ok) { set((q) => (q.reading === to ? { letters: [...(q.letters ?? []), a.letter] } : {})); void loadThreads(); } return a; }
export function openChat(chat: Tab | null) {
  if (chat) releaseMouse();
  set((q) => ({ chat, gestures: false, unread: { room: chat === 'room' ? 0 : q.unread.room, near: chat === 'near' ? 0 : q.unread.near } }));
  if (chat === 'letters') void loadThreads();
}
export function makeGesture(g: Gesture) { useCast.getState().visitor?.gesture(g); if (get().status === 'on') void ask('gesture', g); set({ gestures: false }); }
export async function setPresence(p: Presence) { const me = get().me; if (!me) return; set({ me: { ...me, presence: p } }); if (get().status === 'on') await tryTo('presence', p); else await saveMe({ presence: p }).catch((e: Error) => notify(e.message)); }
export async function block(id: number, on: boolean) { if (on) { await api('POST', '/blocks', { id }); set((q) => ({ lines: q.lines.filter((l) => l.from !== id), heard: q.heard.filter((l) => l.from !== id), asks: q.asks.filter((a) => a.from !== id) })); const t = tracks.get(id); if (t) t.bubble = null; } else await api('DELETE', `/blocks/${id}`); void loadThreads(); }
/** Close whatever is open on top of the room. True if there was something. */
export function putAway() { const s = get(); if (!s.gestures && s.card === null && !s.chat) return false; set({ gestures: false, card: null, ...(s.gestures || s.card !== null ? {} : { chat: null }) }); return true; }
