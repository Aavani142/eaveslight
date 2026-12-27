import { describe, expect, it } from 'vitest';
import { checkPassword, hashPassword } from '../server/accounts';
import { tidy } from '../src/net/protocol';
import { account, befriend, cafe, call, guest, look } from './guests';

describe('accounts', () => {
  it('stores passwords so they cannot be read back, and checks them', async () => {
    const h = await hashPassword('correct horse'); expect(h).not.toContain('correct');
    expect(await checkPassword('correct horse', h)).toBe(true); expect(await checkPassword('correct horsf', h)).toBe(false);
    expect(await hashPassword('correct horse')).not.toBe(h);
  });
  it('signs up, remembers you, and logs you out', async () => {
    const r = await call('POST', '/signup', { username: 'Mira', password: 'a long password', name: 'Mira', look });
    expect(r.status).toBe(200); expect(r.cookie).toMatch(/HttpOnly; SameSite=Lax/); expect(JSON.stringify(r.body)).not.toMatch(/password|scrypt/);
    const cookie = r.cookie.split(';')[0];
    expect((await call('GET', '/me', undefined, cookie)).body.me.look).toEqual(look);
    await call('POST', '/logout', {}, cookie); expect((await call('GET', '/me', undefined, cookie)).body.me).toBeNull();
    expect((await call('POST', '/login', { username: 'mira', password: 'a long password' })).status).toBe(200);
  });
  it('never keeps a session token in the database', async () => { const a = await account('mira'); const token = a.cookie.split('=')[1]; expect(JSON.stringify(cafe.db.raw.prepare('SELECT * FROM sessions').all())).not.toContain(token); });
  it('refuses bad names, weak passwords, taken names and impossible looks', async () => {
    const good = { username: 'mira', password: 'a long password', name: 'Mira', look };
    for (const [bad, status] of [[{ username: 'a b' }, 400], [{ username: '<b>x</b>' }, 400], [{ password: 'short' }, 400], [{ password: 'x'.repeat(300) }, 400], [{ name: 'x'.repeat(40) }, 400], [{ look: { ...look, head: '../../etc' } }, 400], [{ look: { ...look, extra: 1 } }, 400], [{ look: null }, 400]] as const) expect((await call('POST', '/signup', { ...good, ...bad })).status, JSON.stringify(bad)).toBe(status);
    await call('POST', '/signup', good); expect((await call('POST', '/signup', { ...good, username: 'MIRA' })).status).toBe(409);
  });
  it('gives the same answer for a wrong password and an unknown name, then slows guessing down', async () => {
    await account('mira');
    const wrong = await call('POST', '/login', { username: 'mira', password: 'nope nope' }), nobody = await call('POST', '/login', { username: 'nobody', password: 'nope nope' });
    expect([wrong.status, wrong.body.error]).toEqual([nobody.status, nobody.body.error]);
    let last = 0; for (let i = 0; i < 7; i++) last = (await call('POST', '/login', { username: 'mira', password: 'nope nope' })).status; expect(last).toBe(429);
  });
  it('refuses requests sent from another site', async () => { const a = await account('mira'); expect((await call('PATCH', '/me', { name: 'Hacked' }, a.cookie, { origin: 'https://elsewhere.example' })).status).toBe(403); });
  it('changing the password ends other sessions', async () => {
    const a = await account('mira'), b = (await call('POST', '/login', { username: 'mira', password: 'a long password' })).cookie.split(';')[0];
    expect((await call('POST', '/password', { password: 'wrong wrong', next: 'another password' }, a.cookie)).status).toBe(403);
    expect((await call('POST', '/password', { password: 'a long password', next: 'another password' }, a.cookie)).status).toBe(200);
    expect((await call('GET', '/me', undefined, b)).body.me).toBeNull(); expect((await call('GET', '/me', undefined, a.cookie)).body.me).not.toBeNull();
  });
  it('closing an account removes everything about it', async () => {
    const a = await guest('mira'), b = await guest('oren'); await befriend(a, b); await a.ask('write', { to: b.id, text: 'hello' }); await a.ask('say', { text: 'hi all' });
    expect((await call('DELETE', '/me', { password: 'a long password' }, a.cookie)).status).toBe(200); await b.next('left', (id) => id === a.id);
    for (const t of ['users', 'profiles', 'avatars', 'sessions', 'messages', 'conversations', 'acquaintances', 'visits']) expect(JSON.stringify(cafe.db.raw.prepare(`SELECT * FROM ${t}`).all()), t).not.toMatch(/mira|hello|hi all/i);
  });
  it('keeps profile changes and cleans what is written', async () => {
    const a = await account('mira');
    const r = await call('PATCH', '/me', { name: '  Mira \u202e K ', bio: 'one\n\n\n\ntwo', interests: ['tea', 'tea', ' maps '], presence: 'dnd', takesRequests: false, look: { ...look, hair: 3 } }, a.cookie);
    expect(r.body.me).toMatchObject({ name: 'Mira K', bio: 'one\n\ntwo', interests: ['tea', 'maps'], presence: 'dnd', takesRequests: false, look: { hair: 3 } });
    expect((await call('PATCH', '/me', { presence: 'constructor' }, a.cookie)).status).toBe(400);
  });
});

it('cleans text without losing emoji or accents', () => { expect(tidy(' e\u0301 👩‍🍳  ok ', 20)).toBe('é 👩‍🍳 ok'); expect(tidy('👋'.repeat(21), 20)).toBeNull(); expect(tidy({}, 5)).toBeNull(); });
