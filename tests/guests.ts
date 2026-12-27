// The local stand-in for Supabase with the real migrations in it, and people who connect to it over real channels.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { RealtimeClient, type RealtimeChannel } from '@supabase/supabase-js';
import { openLocal, type Local } from '../supabase/local.mjs';
import { randomLook, type Look } from '../src/config/avatar';
import { HALL, type Answer, type Arrival, type Me, type Steps } from '../src/net/protocol';
import { world } from '../src/world/simulation';
import { FloorPlan } from '../src/systems/nav';

let http: Server, base = '';
export let local: Local;
export const problems: string[] = [];
const lines: RealtimeClient[] = [];
beforeAll(async () => {
  http = createServer((req, res) => void local.web(req, res));
  local = await openLocal(http, { log: (...a) => problems.push(a.join(' ')) });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
}, 60_000);
afterEach(async () => {
  for (const l of lines.splice(0)) void l.disconnect();
  for (const t of ['reports', 'users', 'talks', 'allowances']) await sql(`delete from cafe.${t}`); await sql("delete from cafe.rooms where code <> 'HALL'"); await sql('update cafe.rooms set capacity = 6'); await sql('delete from auth.users'); await sql('delete from realtime.messages');
  expect(problems.splice(0)).toEqual([]);
});
afterAll(async () => { await local.close(); http.closeAllConnections(); http.close(); });

export const sql = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await local.db.query<T>(q, p)).rows;
/** Passwords are slow to check on purpose. Tests about other things can do without the wait. */
export const quickPasswords = () => sql("create or replace function cafe.hashed(password text) returns text language sql set search_path = '' as $$ select extensions.crypt(encode(extensions.digest(normalize(password, NFKC), 'sha256'), 'hex'), extensions.gen_salt('bf', 4)) $$");
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const look: Look = randomLook(() => 0.4);
export type Reply = Answer & Record<string, never> & { error: string; me: Me; arrival: Arrival };
export async function rpc(token: string, what: string, q: unknown = {}, win = '') {
  const r = await fetch(`${base}/rest/v1/rpc/cafe`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ what, q, win }) });
  return (await r.json()) as Reply;
}
export async function browser() { const r = await fetch(`${base}/auth/v1/signup`, { method: 'POST', body: '{}' }); const s = (await r.json()) as { access_token: string; user: { id: string } }; return { token: s.access_token, auth: s.user.id }; }
export async function account(name: string) {
  const b = await browser(), r = await rpc(b.token, 'sign_up', { username: name, password: 'a long password', name, look }); expect(r.error).toBeUndefined();
  return { ...b, id: r.me.id, name };
}
type Acct = Awaited<ReturnType<typeof account>>;
export interface Guest extends Acct { win: string; pass: string; live: RealtimeClient; heard: { ev: string; v: never; r: number }[]; ask: (what: string, q?: unknown) => Promise<Reply>; next: <T>(ev: string, test?: (v: T) => boolean) => Promise<T>; all: (ev: string) => never[]; x: number; z: number; n: number }
let windows = 0;
export const join = (live: RealtimeClient, topic: string, f: (c: RealtimeChannel) => void = () => undefined) => { const c = live.channel(topic, { config: { private: true } }); f(c); return new Promise<RealtimeChannel | null>((done) => c.subscribe((s) => done(s === 'SUBSCRIBED' ? c : null))); };
export async function connect(a: Acct): Promise<Guest> {
  const live = new RealtimeClient(`${base.replace('http', 'ws')}/realtime/v1`, { params: { apikey: 'local' }, accessToken: async () => a.token }); lines.push(live); await live.setAuth();
  const heard: Guest['heard'] = [], win = `test-window-${++windows}`;
  const g: Guest = {
    ...a, win, live, heard, pass: '', x: 0, z: 0, n: 0,
    ask: (what, q) => rpc(a.token, what, q, win),
    all: (ev) => heard.filter((h) => h.ev === ev).map((h) => h.v),
    next: async (ev, test = () => true) => { for (let i = 0; i < 200; i++) { const h = heard.find((q) => q.ev === ev && test(q.v)); if (h) return h.v; await wait(10); } throw new Error(`${a.name} never heard ${ev}`); },
  };
  expect(await join(live, `desk:${a.auth}:${win}`, (c) => c.on('broadcast', { event: '*' }, (m) => heard.push({ ev: m.event, r: (m.payload as { r: number }).r, v: (m.payload as { a: never[] }).a[0] })))).not.toBeNull();
  return g;
}
export async function enter(g: Guest, code = HALL) { const r = await g.ask('join', { code }); expect(r.error).toBeUndefined(); Object.assign(g, { x: r.arrival.at.x, z: r.arrival.at.z, pass: r.arrival.pass }); return r.arrival; }
export async function guest(name: string, code = HALL) { const g = await connect(await account(name)); await enter(g, code); return g; }
const floor = new FloorPlan(world.colliders);
/** Reports each corner of the way there, with the time it takes to walk already gone by. */
export async function walk(g: Guest, to: { x: number; z: number }) {
  const way = floor.route(g, to) ?? [to];
  for (const [i, p] of way.entries()) for (;;) {
    const d = Math.hypot(p.x - g.x, p.z - g.z), s = Math.min(1, 4 / Math.max(d, 1e-6)); g.x += (p.x - g.x) * s; g.z += (p.z - g.z) * s;
    await sql('update cafe.places set budget = 5 where user_id = $1', [g.id]);
    const last = i === way.length - 1 && s === 1; const r = await g.ask('step', { at: [g.x, g.z, 0, last ? 0 : 2.5, ++g.n] }); expect(r).toEqual({ ok: true }); if (s === 1) break;
  }
}
/** Lets time pass for someone whose browser has gone quiet. */
export const quiet = (g: Guest, seconds: number) => sql('update cafe.places set beat = beat - make_interval(secs => $2) where user_id = $1', [g.id, seconds]);
export const befriend = async (a: Guest, b: Guest) => { expect((await a.ask('ask', { to: b.id })).error).toBeUndefined(); await b.next('asked'); expect((await b.ask('answer', { from: a.id, yes: true })).error).toBeUndefined(); };
export type { Steps };
