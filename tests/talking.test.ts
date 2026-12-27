import { beforeAll, describe, expect, it } from 'vitest';
import type { Line, Talk } from '../src/net/protocol';
import { account, befriend, connect, enter, guest, problems, quickPasswords, sql, wait, walk } from './guests';

beforeAll(quickPasswords);
describe('talking', () => {
  it('room chat reaches everyone, is kept for latecomers, and has limits', async () => {
    const a = await guest('mira'), b = await guest('oren');
    await a.ask('say', { text: ' Hello <b>there</b> 👋 ' }); expect(await b.next<Line>('said')).toMatchObject({ from: a.id, name: 'mira', text: 'Hello <b>there</b> 👋' }); await a.next('said');
    expect((await a.ask('say', { text: 'Hello <b>there</b> 👋' })).error).toMatch(/just said/); expect((await a.ask('say', { text: 'x'.repeat(281) })).error).toMatch(/280/); expect((await a.ask('say', { text: ' \u200b ' })).ok).toBe(false);
    let slowed = false; for (let i = 0; i < 8; i++) slowed ||= /Too many/.test((await a.ask('say', { text: `line ${i}` })).error ?? ''); expect(slowed).toBe(true);
    const lines = (await enter(await connect(await account('pia')))).lines; expect(lines[0].text).toContain('Hello'); expect(lines.map((l) => l.id)).toEqual([...lines.map((l) => l.id)].sort((x, y) => x - y));
  });
  it('a nearby conversation needs a yes, and only its members hear it', async () => {
    const a = await guest('mira'), b = await guest('oren'), c = await guest('pia');
    expect((await a.ask('talk', { text: 'psst' })).ok).toBe(false); expect((await b.ask('answer', { from: a.id, yes: true })).ok).toBe(false);
    await a.ask('ask', { to: b.id }); await b.next('asked'); expect(b.all('talking')).toEqual([]);
    await b.ask('answer', { from: a.id, yes: true }); expect((await a.next<Talk>('talking')).members.map((m) => m.id)).toEqual([a.id, b.id]);
    await a.ask('talk', { text: 'between us' }); await b.next('heard'); await wait(50); expect(c.all('heard')).toEqual([]);
    expect(JSON.stringify(await sql('select * from cafe.messages'))).not.toContain('between us');
    await walk(a, { x: 6.5, z: 4 }); await a.next('talking', (t) => t === null); await b.next('talking', (t) => t === null); expect(await sql('select * from cafe.talks')).toEqual([]);
  });
  it('a third person can join, and leaving two behind keeps the conversation', async () => {
    const a = await guest('mira'), b = await guest('oren'), c = await guest('pia'); await befriend(a, b); await befriend(c, a); expect((await b.next<Talk>('talking', (t) => t?.members.length === 3)).members.map((m) => m.name)).toEqual(['mira', 'oren', 'pia']);
    b.heard.length = 0; await a.ask('hush'); expect((await b.next<Talk>('talking')).members.length).toBe(2); await c.ask('hush'); await b.next('talking', (t) => t === null);
  });
  it('respects do not disturb, no requests, a no, and distance', async () => {
    const a = await guest('mira'), b = await guest('oren');
    await b.ask('presence', 'dnd'); expect((await a.ask('ask', { to: b.id })).error).toMatch(/disturbed/); await b.ask('presence', 'available');
    await b.ask('save_me', { takesRequests: false }); expect((await a.ask('ask', { to: b.id })).error).toMatch(/themselves/); await b.ask('save_me', { takesRequests: true });
    await a.ask('ask', { to: b.id }); await b.ask('answer', { from: a.id, yes: false }); await a.next('declined'); expect(await sql('select * from cafe.acquaintances')).toEqual([]);
    b.heard.length = 0; await walk(a, { x: 6.5, z: 4 }); expect((await a.ask('ask', { to: b.id })).error).toMatch(/closer/); await wait(40); expect(b.all('asked')).toEqual([]);
  });
  it('a blocked person cannot reach you in any way', async () => {
    const a = await guest('mira'), b = await guest('oren'); await befriend(a, b); await a.ask('write', { to: b.id, text: 'before' });
    expect((await b.ask('block', { id: a.id })).ok).toBe(true); await a.next('talking', (t) => t === null); await wait(50); b.heard.length = 0;
    expect((await a.ask('ask', { to: b.id })).error).toMatch(/keeping to themselves/); expect((await a.ask('write', { to: b.id, text: 'after' })).ok).toBe(false); await a.ask('say', { text: 'to everyone' }); await wait(80);
    expect(b.heard.map((h) => h.ev)).toEqual([]); expect(await a.ask('card', { id: b.id })).toMatchObject({ card: { bio: '', status: '', takesRequests: false } }); expect(await b.ask('blocks')).toMatchObject({ blocks: [{ id: a.id }] });
    await b.ask('unblock', { id: a.id }); expect((await a.ask('ask', { to: b.id })).ok).toBe(true);
  });
  it('letters are only for the two people they are between', async () => {
    const a = await guest('mira'), b = await guest('oren'), c = await guest('pia');
    expect((await a.ask('write', { to: b.id, text: 'hello' })).ok).toBe(false); // strangers cannot
    await befriend(a, b); expect(await b.ask('threads')).toMatchObject({ threads: [{ last: '', open: true }] }); expect((await a.ask('write', { to: b.id, text: 'a secret' })).ok).toBe(true); expect(JSON.stringify(await b.next('letter'))).not.toContain('secret');
    expect(await b.ask('threads')).toMatchObject({ threads: [{ unread: 1, last: 'a secret' }] }); expect(await b.ask('letters', { with: a.id })).toMatchObject({ letters: [{ text: 'a secret', mine: false }] }); expect(await b.ask('threads')).toMatchObject({ threads: [{ unread: 0 }] });
    for (const q of [{ with: a.id }, { with: b.id }, { with: c.id }, { with: `${a.id}`, reader: b.id }]) expect(await c.ask('letters', q)).toEqual({ ok: true, letters: [] });
    expect(await c.ask('threads')).toMatchObject({ threads: [] }); expect(c.all('letter')).toEqual([]); expect((await c.ask('write', { to: a.id, text: 'let me in' })).ok).toBe(false);
  });
  it('takes reports without telling the person reported', async () => {
    const a = await guest('mira'), b = await guest('oren');
    expect((await a.ask('report', { id: b.id, reason: 'nonsense' })).ok).toBe(false); expect((await a.ask('report', { id: b.id, reason: 'spam', detail: 'adverts' })).ok).toBe(true);
    expect(await sql('select reporter::int, reported::int, reason, detail from cafe.reports')).toEqual([{ reporter: a.id, reported: b.id, reason: 'spam', detail: 'adverts' }]); await wait(40); expect(b.heard).toEqual([]);
  });
  it('survives nonsense in every request', async () => {
    const a = await guest('mira'), b = await guest('oren'), all = ['join', 'nothing', 'sit', 'rise', 'gesture', 'mood', 'presence', 'say', 'talk', 'hush', 'card', 'ask', 'answer', 'threads', 'letters', 'write', 'step', 'beat', 'block', 'unblock', 'report', 'save_me', 'open_room', 'close_room', 'change_password', 'me', 'sign_up', 'log_in'];
    for (const what of all) for (const q of [null, 7, 'x', [], { to: {} }, { text: 5, id: 1e30, at: 9 }]) await a.ask(what, q);
    problems.length = 0; // a refusal by the database is fine; what matters is that the café is still open
    expect((await b.ask('say', { text: 'still open' })).ok).toBe(true); expect((await a.ask('beat')).ok).toBe(true); expect((await sql("select has_table_privilege('anon', 'cafe.users', 'select') as x"))[0].x).toBe(false);
  });
});
