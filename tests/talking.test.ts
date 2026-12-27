import { describe, expect, it } from 'vitest';
import { HALL, type Arrival, type Line, type Talk } from '../src/net/protocol';
import { account, befriend, cafe, call, connect, guest, wait, walk } from './guests';

describe('talking', () => {
  it('room chat reaches everyone, is kept for latecomers, and has limits', async () => {
    const a = await guest('mira'), b = await guest('oren');
    await a.ask('say', { text: ' Hello <b>there</b> 👋 ' }); expect(await b.next<Line>('said')).toMatchObject({ from: a.id, name: 'mira', text: 'Hello <b>there</b> 👋' });
    expect((await a.ask('say', { text: 'Hello <b>there</b> 👋' })).error).toMatch(/just said/); expect((await a.ask('say', { text: 'x'.repeat(281) })).error).toMatch(/280/); expect((await a.ask('say', { text: ' \u200b ' })).ok).toBe(false);
    let slowed = false; for (let i = 0; i < 8; i++) slowed ||= /Too many/.test((await a.ask('say', { text: `line ${i}` })).error ?? ''); expect(slowed).toBe(true);
    const c = await account('pia'), g = await connect(c.cookie); expect(((await g.ask('join', { code: HALL })).arrival as Arrival).lines[0].text).toContain('Hello');
  });
  it('a nearby conversation needs a yes, and only its members hear it', async () => {
    const a = await guest('mira'), b = await guest('oren'), c = await guest('pia');
    expect((await a.ask('talk', { text: 'psst' })).ok).toBe(false); expect((await b.ask('answer', { from: a.id, yes: true })).ok).toBe(false);
    await a.ask('ask', { to: b.id }); await b.next('asked'); expect(b.all('talking')).toEqual([]);
    await b.ask('answer', { from: a.id, yes: true }); expect((await a.next<Talk>('talking')).members.map((m) => m.id).sort()).toEqual([a.id, b.id].sort());
    await a.ask('talk', { text: 'between us' }); await b.next('heard'); await wait(50); expect(c.all('heard')).toEqual([]);
    expect(JSON.stringify(cafe.db.raw.prepare('SELECT * FROM messages').all())).not.toContain('between us');
    await walk(a, { x: 3.4, z: 3.4 }); await walk(a, { x: 6.5, z: 4 }); await a.next('talking', (t) => t === null); await b.next('talking', (t) => t === null);
  }, 20000);
  it('respects do not disturb, no requests, and distance', async () => {
    const a = await guest('mira'), b = await guest('oren');
    await b.ask('presence', 'dnd'); expect((await a.ask('ask', { to: b.id })).error).toMatch(/disturbed/); await b.ask('presence', 'available');
    await call('PATCH', '/me', { takesRequests: false }, b.cookie); expect((await a.ask('ask', { to: b.id })).error).toMatch(/themselves/); await call('PATCH', '/me', { takesRequests: true }, b.cookie);
    await walk(a, { x: 0, z: -1.2 + 0.4 }).catch(() => undefined); await walk(a, { x: 4, z: 3.6 }); expect((await a.ask('ask', { to: b.id })).error).toMatch(/closer/); expect(b.all('asked')).toEqual([]);
  }, 20000);
  it('a blocked person cannot reach you in any way', async () => {
    const a = await guest('mira'), b = await guest('oren'); await befriend(a, b); await a.ask('write', { to: b.id, text: 'before' });
    expect((await call('POST', '/blocks', { id: a.id }, b.cookie)).status).toBe(200); await a.next('talking', (t) => t === null); b.heard.length = 0;
    expect((await a.ask('ask', { to: b.id })).error).toMatch(/keeping to themselves/); expect((await a.ask('write', { to: b.id, text: 'after' })).ok).toBe(false); await a.ask('say', { text: 'to everyone' }); await wait(80);
    expect(b.heard.map((h) => h.ev)).toEqual([]); const c = await a.ask('card', { id: b.id }); expect(c.card).toMatchObject({ bio: '', status: '', takesRequests: false });
    await call('DELETE', `/blocks/${a.id}`, undefined, b.cookie); expect((await a.ask('ask', { to: b.id })).ok).toBe(true);
  });
  it('letters are only for the two people they are between', async () => {
    const a = await guest('mira'), b = await guest('oren'), c = await guest('pia');
    expect((await a.ask('write', { to: b.id, text: 'hello' })).ok).toBe(false); // strangers cannot
    await befriend(a, b); expect((await a.ask('write', { to: b.id, text: 'a secret' })).ok).toBe(true); await b.next('letter');
    expect((await b.ask('threads')).threads).toMatchObject([{ unread: 1, last: 'a secret' }]); expect((await b.ask('letters', { with: a.id })).letters).toMatchObject([{ text: 'a secret', mine: false }]); expect((await b.ask('threads')).threads).toMatchObject([{ unread: 0 }]);
    for (const q of [{ with: a.id }, { with: b.id }, { with: c.id }, { with: `${a.id}`, reader: b.id }]) expect((await c.ask('letters', q)).letters).toEqual([]);
    expect((await c.ask('threads')).threads).toEqual([]); expect(c.all('letter')).toEqual([]); expect((await c.ask('write', { to: a.id, text: 'let me in' })).ok).toBe(false);
  });
  it('takes reports without telling the person reported', async () => {
    const a = await guest('mira'), b = await guest('oren');
    expect((await call('POST', '/reports', { id: b.id, reason: 'nonsense' }, a.cookie)).status).toBe(400); expect((await call('POST', '/reports', { id: b.id, reason: 'spam', detail: 'adverts' }, a.cookie)).status).toBe(200);
    expect(cafe.db.raw.prepare('SELECT reporter, reported, reason, detail FROM reports').all()).toEqual([{ reporter: a.id, reported: b.id, reason: 'spam', detail: 'adverts' }]); await wait(30); expect(b.heard.filter((h) => !['steps'].includes(h.ev))).toEqual([]);
  });
  it('survives nonsense sent on every channel', async () => {
    const a = await guest('mira'), b = await guest('oren');
    for (const ev of ['join', 'leave2', 'sit', 'rise', 'gesture', 'mood', 'presence', 'say', 'talk', 'hush', 'card', 'ask', 'answer', 'threads', 'letters', 'write', 'move']) for (const v of [null, 7, 'x', [], { to: {} }, { text: 5 }]) a.sock.emit(ev, v);
    await wait(150); expect((await b.ask('say', { text: 'still open' })).ok).toBe(true);
  });
});

