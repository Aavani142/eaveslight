// A real server on a spare port, and people who connect to it over real sockets.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { openCafe } from '../server/cafe';
import { randomLook, type Look } from '../src/config/avatar';
import { HALL, type Arrival, type Me, type RoomInfo } from '../src/net/protocol';
import { world } from '../src/world/simulation';
import { FloorPlan } from '../src/systems/nav';

let http: Server, base = '';
export let cafe: ReturnType<typeof openCafe>;
const socks: Socket[] = [];
beforeEach(async () => {
  http = createServer((req, res) => void cafe.api(req, res));
  cafe = openCafe(http, { file: ':memory:', grace: 400, signups: 100 });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});
afterEach(async () => { for (const s of socks.splice(0)) s.disconnect(); await cafe.close(); http.closeAllConnections(); http.close(); });

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function call(method: string, path: string, body?: unknown, cookie = '', headers: Record<string, string> = {}) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), cookie, ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json()) as Record<string, never> & { me: Me; error: string; room: RoomInfo }, cookie: r.headers.get('set-cookie') ?? '' };
}
export const look: Look = randomLook(() => 0.4);
export interface Guest { cookie: string; id: number; name: string; sock: Socket; heard: { ev: string; v: never }[]; ask: (ev: string, q?: unknown) => Promise<{ ok: boolean; error?: string } & Record<string, never>>; next: <T>(ev: string, test?: (v: T) => boolean) => Promise<T>; all: (ev: string) => never[]; x: number; z: number }
export async function account(name: string) { const r = await call('POST', '/signup', { username: name, password: 'a long password', name, look }); expect(r.status).toBe(200); return { cookie: r.cookie.split(';')[0], id: r.body.me.id }; }
export async function connect(cookie: string, id = 0, name = ''): Promise<Guest> {
  const sock = io(base, { extraHeaders: { cookie }, transports: ['websocket'], reconnection: false, forceNew: true }); socks.push(sock);
  const heard: Guest['heard'] = []; sock.onAny((ev: string, v: unknown) => { heard.push({ ev, v: v as never }); });
  await new Promise<void>((ok, bad) => { sock.once('connect', ok); sock.once('connect_error', bad); });
  return {
    cookie, id, name, sock, heard, x: 0, z: 0,
    ask: (ev, q) => sock.timeout(2000).emitWithAck(ev, ...(q === undefined ? [] : [q])),
    all: (ev) => heard.filter((h) => h.ev === ev).map((h) => h.v),
    next: async (ev, test = () => true) => { for (let i = 0; i < 200; i++) { const h = heard.find((q) => q.ev === ev && test(q.v)); if (h) return h.v; await wait(10); } throw new Error(`${name} never heard ${ev}`); },
  };
}
export async function guest(name: string, code: string | null = HALL) {
  const a = await account(name), g = await connect(a.cookie, a.id, name);
  if (code) { const r = await g.ask('join', { code }); expect(r.ok).toBe(true); Object.assign(g, { x: (r.arrival as Arrival).at.x, z: (r.arrival as Arrival).at.z }); }
  return g;
}
const floor = new FloorPlan(world.colliders);
/** Walks there at a walking pace, as a browser would. */
export async function walk(g: Guest, to: { x: number; z: number }) {
  for (const p of floor.route(g, to) ?? [to]) for (;;) {
    const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < 0.01) break;
    const s = Math.min(1, 0.2 / d); g.x += (p.x - g.x) * s; g.z += (p.z - g.z) * s;
    g.sock.emit('move', [g.x, g.z, 0, 2.5]); await wait(68);
  }
  g.sock.emit('move', [g.x, g.z, 0, 0]);
}
export const befriend = async (a: Guest, b: Guest) => { expect((await a.ask('ask', { to: b.id })).ok).toBe(true); await b.next('asked'); expect((await b.ask('answer', { from: a.id, yes: true })).ok).toBe(true); };

