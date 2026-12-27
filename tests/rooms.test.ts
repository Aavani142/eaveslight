import { describe, expect, it } from 'vitest';
import { canStep } from '../server/rooms';
import { HALL, type Arrival, type Line, type Visitor } from '../src/net/protocol';
import { seatById, world } from '../src/world/simulation';
import { account, cafe, call, connect, guest, look, wait, walk } from './guests';

describe('sharing a room', () => {
  it('needs a session', async () => { await expect(connect('')).rejects.toThrow('signed-out'); });
  it('two people see each other arrive, walk, sit, stand and leave', async () => {
    const a = await guest('mira'), b = await guest('oren');
    const seen = await a.next<Visitor>('arrived'); expect(seen).toMatchObject({ id: b.id, name: 'oren', look }); expect(seen).not.toHaveProperty('sock'); expect(seen).not.toHaveProperty('bio');
    await walk(a, { x: 0, z: 1.6 }); const steps = await b.next<number[][]>('steps', (s) => s[0][4] === 0); expect(steps[0][0]).toBe(a.id); expect(Math.hypot(steps[0][1] - a.x, steps[0][2] - a.z)).toBeLessThan(0.01);
    const seat = seatById.get('small-0-w:0')!; await walk(a, { x: -2.9, z: 2.75 }); expect(await a.ask('sit', { seat: seat.id })).toMatchObject({ ok: true });
    expect(await b.next('sat')).toMatchObject({ id: a.id, seat: seat.id });
    await walk(b, { x: -2.9, z: 2.75 }); expect((await b.ask('sit', { seat: seat.id })).error).toMatch(/Somebody/);
    expect((await a.ask('rise')).ok).toBe(true); await b.next('rose'); expect((await b.ask('sit', { seat: seat.id })).ok).toBe(true);
    await a.ask('leave'); expect(await b.next('left')).toBe(a.id);
  });
  it('someone arriving later finds everyone where they are', async () => {
    const a = await guest('mira'); await walk(a, { x: -2.9, z: 2.75 }); await a.ask('sit', { seat: 'small-0-w:0' });
    const acct = await account('oren'), b = await connect(acct.cookie), r = await b.ask('join', { code: HALL });
    expect((r.arrival as Arrival).people).toMatchObject([{ id: a.id, seat: 'small-0-w:0' }]);
  });
  it('does not believe impossible movement or distant chairs', async () => {
    const a = await guest('mira'), b = await guest('oren');
    a.sock.emit('move', [-8, -5, 0, 1]); expect(await a.next('put')).toMatchObject({ x: a.x, z: a.z });
    a.sock.emit('move', [NaN, 'x', 0, 1]); a.sock.emit('move', 'nonsense'); a.sock.emit('move', [a.x, a.z, 0, 1e9]);
    await wait(150); for (const s of b.all('steps') as unknown as number[][][]) expect(Math.hypot(s[0][1] - a.x, s[0][2] - a.z)).toBeLessThan(0.01);
    expect((await a.ask('sit', { seat: 'small-0-w:0' })).error).toMatch(/too far/); expect((await a.ask('sit', { seat: '__proto__' })).error).toMatch(/no such chair/);
    const t = world.colliders.find((c) => c.type === 'circle')!; expect(canStep({ x: t.x + 0.9, z: t.z }, { x: t.x, z: t.z }, 9)).toBe(false);
  });
  it('a dropped connection keeps the chair for a moment, then gives it up', async () => {
    const a = await guest('mira'), b = await guest('oren'); await walk(a, { x: -2.9, z: 2.75 }); await a.ask('sit', { seat: 'small-0-w:0' });
    a.sock.disconnect(); await b.next('away', (q: { here: boolean }) => !q.here);
    const again = await connect(a.cookie, a.id, 'mira'), r = await again.ask('join', { code: HALL }); expect((r.arrival as Arrival).at.seat).toBe('small-0-w:0'); await b.next('away', (q: { here: boolean }) => q.here);
    again.sock.disconnect(); await wait(700); expect(b.all('left')).toEqual([a.id]);
  });
  it('the newest window wins, and nobody appears twice', async () => {
    const a = await guest('mira'), b = await guest('oren'), second = await connect(a.cookie, a.id, 'mira');
    const r = await second.ask('join', { code: HALL }); expect((r.arrival as Arrival).people.map((p) => p.id)).toEqual([b.id]);
    await a.next('elsewhere'); await wait(50); expect(a.sock.connected).toBe(false); expect(cafe.rooms.info(cafe.db.room(HALL)!).count).toBe(2);
  });
  it('separate rooms hear and see nothing of each other', async () => {
    const a = await guest('mira'), owner = await account('oren'), made = await call('POST', '/rooms', { name: 'Quiet corner' }, owner.cookie), code = made.body.room.code;
    const b = await connect(owner.cookie, owner.id, 'oren'); expect(((await b.ask('join', { code })).arrival as Arrival).people).toEqual([]);
    await a.ask('say', { text: 'anyone here?' }); await b.ask('say', { text: 'just me' }); await walk(a, { x: 0, z: 1.9 }); await wait(150);
    expect(b.heard.filter((h) => h.ev !== 'said' || (h.v as Line).from !== b.id)).toEqual([]); expect(a.all('arrived')).toEqual([]);
    expect((await a.ask('ask', { to: b.id })).ok).toBe(false); expect((await a.ask('card', { id: b.id })).ok).toBe(false);
    const c = await guest('pia', code); expect((c.all('said'))).toEqual([]); await b.next('arrived');
  });
  it('codes that do not exist open nothing, and guessing is slowed', async () => {
    const a = await guest('mira', null); let e = ''; for (let i = 0; i < 12; i++) e = (await a.ask('join', { code: `ZZZZ${10 + i}` })).error!; expect(e).toMatch(/Too many/);
  });
  it('a full front room opens another', async () => {
    cafe.db.raw.prepare('UPDATE rooms SET capacity = 2').run();
    const names = ['mira', 'oren', 'pia'], codes: string[] = [];
    for (const n of names) { const a = await account(n), g = await connect(a.cookie); codes.push(((await g.ask('join', { code: HALL })).arrival as Arrival).room.code); }
    expect(codes).toEqual([HALL, HALL, 'HALL2']);
    const d = await account('quin'); cafe.db.addRoom('SMALL1', 'Small', 'private', 2, d.id); for (const n of ['rae', 'sol']) await guest(n, 'SMALL1');
    expect((await (await connect(d.cookie)).ask('join', { code: 'SMALL1' })).error).toMatch(/full/);
  });
});

