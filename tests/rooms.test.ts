import { beforeAll, describe, expect, it } from 'vitest';
import { HALL, type Line, type Visitor } from '../src/net/protocol';
import { standable } from '../src/net/standable';
import { seatById, world } from '../src/world/simulation';
import { account, browser, connect, enter, guest, join, local, look, quickPasswords, quiet, rpc, sql, wait, walk, type Guest, type Steps } from './guests';

beforeAll(quickPasswords);
const chair = 'small-0-w:0', by = { x: -2.9, z: 2.75 };
const sit = (g: Guest, seat = chair, stand = by) => g.ask('sit', { seat, stand, at: [g.x, g.z, 0, 0, ++g.n] });
describe('sharing a room', () => {
  it('knows the same chairs as the floor plan', async () => {
    const seats = await sql<{ id: string; x: number; z: number; rot: number }>('select * from cafe.seats'); expect(seats.length, 'run seatsSql() from supabase/seats.ts into a new migration').toBe(world.seats.length);
    for (const s of seats) { const w = seatById.get(s.id)!; expect(Math.hypot(w.x - s.x, w.z - s.z) + Math.abs(w.rot - s.rot), s.id).toBeLessThan(0.001); }
  });
  it('needs an account', async () => { const b = await browser(); expect((await rpc(b.token, 'join', { code: HALL }, 'window-1')).error).toMatch(/Log in/); expect((await rpc('local', 'join', { code: HALL }, 'window-1')).error).toMatch(/Log in/); });
  it('two people see each other arrive, walk, sit, stand and leave', async () => {
    const a = await guest('mira'), b = await guest('oren');
    const seen = await a.next<Visitor>('arrived'); expect(seen).toMatchObject({ id: b.id, name: 'oren', look }); expect(seen).not.toHaveProperty('bio');
    await walk(a, { x: 0, z: 1.6 }); expect(await b.next('stood')).toMatchObject({ id: a.id, x: expect.closeTo(a.x, 2), z: expect.closeTo(a.z, 2) });
    await walk(a, by); expect(await sit(a)).toMatchObject({ ok: true, stand: by }); expect(await b.next('sat')).toMatchObject({ id: a.id, seat: chair });
    await walk(b, by); expect((await sit(b)).error).toMatch(/Somebody/);
    expect((await a.ask('rise')).ok).toBe(true); await b.next('rose'); expect((await sit(b)).ok).toBe(true);
    await a.ask('leave'); expect(await b.next('left')).toBe(a.id);
  });
  it('steps go straight to the people in the room, and only from the person walking', async () => {
    const a = await guest('mira'), b = await guest('oren'), got: Steps[] = [], fake: Steps[] = [];
    const steps: Steps = { n: 1, t: 5, s: [[0, 1, 2, 0]] }, out = (await join(a.live, `walk:${a.pass}`, (c) => c.on('broadcast', { event: 'steps' }, (m) => fake.push(m.payload as Steps))))!;
    const ear = (await join(b.live, `walk:${a.pass}`, (c) => c.on('broadcast', { event: 'steps' }, (m) => got.push(m.payload as Steps))))!; expect(ear).not.toBeNull();
    await out.send({ type: 'broadcast', event: 'steps', payload: steps }); await wait(60); expect(got).toEqual([steps]);
    await ear.send({ type: 'broadcast', event: 'steps', payload: { ...steps, n: 99 } }); await wait(60); expect(fake).toEqual([]); // oren cannot move mira
  });
  it('nobody can listen to another person’s news, or to a room they are not in', async () => {
    const a = await guest('mira'), r = await rpc((await account('pia')).token, 'open_room', { name: 'Elsewhere' }), b = await guest('oren', (r as unknown as { room: { code: string } }).room.code);
    expect(await join(b.live, `desk:${a.auth}:${a.win}`)).toBeNull(); expect(await join(b.live, `walk:${a.pass}`)).toBeNull(); expect(await join(b.live, 'anything')).toBeNull(); expect(await join(b.live, `desk:${b.auth}%:x`)).toBeNull();
    await a.ask('say', { text: 'only here' }); await wait(60); expect(b.heard).toEqual([]);
  });
  it('no browser can reach a table or an inner function', async () => {
    for (const role of ['anon', 'authenticated']) for (const q of ['select * from cafe.users', 'select * from cafe.messages', 'delete from cafe.places', "select cafe.own(1)", "select cafe.remove(1)", "select cafe.handle('me', '{}', '')", "select cafe.tell(array[1], 'x', '[]')"])
      await expect(local.db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query(q); }), `${role}: ${q}`).rejects.toThrow(/permission denied/);
  });
  it('someone arriving later finds everyone where they are', async () => {
    const a = await guest('mira'); await walk(a, by); await sit(a);
    const b = await connect(await account('oren')); expect((await enter(b)).people).toMatchObject([{ id: a.id, seat: chair, stand: by }]);
  });
  it('does not believe impossible movement or distant chairs', async () => {
    const a = await guest('mira'), b = await guest('oren'), was = { x: a.x, z: a.z };
    expect(await a.ask('step', { at: [-8, -5, 0, 1, 1] })).toMatchObject({ put: was }); expect(await a.ask('step', { at: [20, 2.75, 0, 1, 1] })).toMatchObject({ put: was });
    for (const at of [[null, 'x', 0, 1, 2], 'nonsense', [1e300, 0, 0, 0, 3], [0, 0], {}, [0, 1, 0, 0, 'n']]) await a.ask('step', { at });
    expect((await sql('select x, z from cafe.places where user_id = $1', [a.id]))[0]).toEqual({ x: expect.closeTo(was.x), z: expect.closeTo(was.z) }); await wait(50); expect(b.all('stood').every((s: { x: number }) => Math.abs(s.x - was.x) < 0.01)).toBe(true);
    expect((await sit(a)).error).toMatch(/too far/); expect((await sit(a, '__proto__')).error).toMatch(/no such chair/);
    const t = world.colliders.find((c) => c.type === 'circle')!; expect(standable(t.x, t.z)).toBe(false); expect(standable(0, 2.75)).toBe(true); expect(standable(40, 0)).toBe(false);
  });
  it('late news does not move anyone back', async () => { const a = await guest('mira'); await walk(a, { x: 0, z: 1.6 }); expect(await a.ask('step', { at: [0, 2.7, 0, 1, a.n - 1] })).toEqual({ ok: true }); expect((await sql('select z from cafe.places'))[0].z).toBeCloseTo(a.z, 2); });
  it('a dropped connection keeps the chair for a moment, then gives it up', async () => {
    const a = await guest('mira'), b = await guest('oren'); await walk(a, by); await sit(a);
    await quiet(a, 14); await b.ask('beat'); await b.next('away', (q: { here: boolean }) => !q.here);
    const r = await a.ask('join', { code: HALL }); expect(r.arrival.at.seat).toBe(chair); await b.next('away', (q: { here: boolean }) => q.here);
    await quiet(a, 26); await b.ask('beat'); expect(await b.next('left')).toBe(a.id); expect((await a.ask('beat')) as object).toMatchObject({ ok: false, out: 'room' });
  });
  it('the newest window wins, and nobody appears twice', async () => {
    const a = await guest('mira'), b = await guest('oren'), second = await connect(a);
    expect((await enter(second)).people.map((p) => p.id)).toEqual([b.id]); await a.next('elsewhere'); expect((await a.ask('say', { text: 'still me' })).ok).toBe(false); await a.ask('leave');
    expect(await sql('select count(*)::int as n from cafe.places')).toEqual([{ n: 2 }]);
  });
  it('separate rooms hear and see nothing of each other', async () => {
    const a = await guest('mira'), owner = await account('oren'), code = ((await rpc(owner.token, 'open_room', { name: 'Quiet corner' })) as unknown as { room: { code: string } }).room.code; expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const b = await connect(owner); expect((await enter(b, code)).people).toEqual([]);
    await a.ask('say', { text: 'anyone here?' }); await b.ask('say', { text: 'just me' }); await b.ask('mood', { time: 'night' }); await walk(a, { x: 0, z: 1.9 }); await wait(80);
    expect(b.heard.filter((h) => h.ev !== 'said' || (h.v as Line).from !== b.id)).toEqual([]); expect(a.all('arrived')).toEqual([]); expect(a.all('mood')).toEqual([]);
    expect((await a.ask('ask', { to: b.id })).ok).toBe(false); expect((await a.ask('card', { id: b.id })).ok).toBe(false);
    expect((await rpc(owner.token, 'close_room', { code })).error).toMatch(/still inside/); expect((await a.ask('close_room', { code })).error).toMatch(/not a room of yours/);
    const c = await connect(await account('pia')); expect((await enter(c, code)).lines.map((l) => l.text)).toEqual(['just me']); await b.next('arrived');
  });
  it('codes that do not exist open nothing, and guessing is slowed', async () => { const a = await connect(await account('mira')); let e = ''; for (let i = 0; i < 12; i++) e = (await a.ask('join', { code: `ZZZZ${10 + i}` })).error; expect(e).toMatch(/Too many/); });
  it('a full front room opens another', async () => {
    await sql('update cafe.rooms set capacity = 2');
    const codes: string[] = []; for (const n of ['mira', 'oren', 'pia']) codes.push((await enter(await connect(await account(n)))).room.code); expect(codes).toEqual([HALL, HALL, 'HALL2']);
    await sql("insert into cafe.rooms (code, name, kind, capacity) values ('SMALL1', 'Small', 'private', 2)"); for (const n of ['rae', 'sol']) await guest(n, 'SMALL1');
    expect((await (await connect(await account('quin'))).ask('join', { code: 'SMALL1' })).error).toMatch(/full/);
  });
});
