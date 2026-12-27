import { describe, expect, it } from 'vitest';
import { tidy } from '../src/net/protocol';
import { account, befriend, browser, guest, look, rpc, sql } from './guests';

const pw = 'a long password';
describe('accounts', () => {
  it('stores passwords so they cannot be read back', async () => {
    const a = await account('mira'), b = await account('oren'), all = await sql<{ password: string }>('select password from cafe.users');
    expect(all[0].password).toMatch(/^\$2a\$10\$.{53}$/); expect(all[0].password).not.toBe(all[1].password); expect(JSON.stringify(await rpc(a.token, 'me'))).not.toMatch(/password|\$2a/); expect(b.id).not.toBe(a.id);
  });
  it('signs up, remembers you, and logs you out', async () => {
    const a = await account('Mira'); expect((await rpc(a.token, 'me')).me.look).toEqual(look);
    await rpc(a.token, 'log_out'); expect((await rpc(a.token, 'me')).me).toBeNull(); expect((await rpc(a.token, 'save_me', { name: 'Ghost' })).error).toMatch(/Log in/);
    const again = await browser(); expect((await rpc(again.token, 'log_in', { username: 'mira', password: pw })).me.id).toBe(a.id);
  });
  it('refuses bad names, weak passwords, taken names and impossible looks', async () => {
    const good = { username: 'mira', password: pw, name: 'Mira', look }, b = await browser();
    for (const bad of [{ username: 'a b' }, { username: '<b>x</b>' }, { username: null }, { password: 'short' }, { password: 'x'.repeat(300) }, { password: 12345678 }, { username: 'a_long_name', password: 'A_LONG_NAME' }, { name: 'x'.repeat(40) }, { look: { ...look, head: '../../etc' } }, { look: { ...look, extra: 1 } }, { look: { ...look, skin: 1e9 } }, { look: null }]) expect((await rpc(b.token, 'sign_up', { ...good, ...bad })).ok, JSON.stringify(bad)).toBe(false);
    expect((await rpc(b.token, 'sign_up', good)).ok).toBe(true); expect((await rpc((await browser()).token, 'sign_up', { ...good, username: 'MIRA' })).error).toMatch(/taken/);
  });
  it('gives the same answer for a wrong password and an unknown name, then slows guessing down', async () => {
    await account('mira'); const b = await browser();
    const wrong = await rpc(b.token, 'log_in', { username: 'mira', password: 'nope nope' }), nobody = await rpc(b.token, 'log_in', { username: 'nobody', password: 'nope nope' }); expect(wrong).toEqual(nobody); expect(wrong.error).toMatch(/do not match/);
    let last = ''; for (let i = 0; i < 7; i++) last = (await rpc(b.token, 'log_in', { username: 'mira', password: 'nope nope' })).error; expect(last).toMatch(/Too many/);
  });
  it('changing the password ends other sessions', async () => {
    const a = await account('mira'), b = await browser(); await rpc(b.token, 'log_in', { username: 'mira', password: pw });
    expect((await rpc(a.token, 'change_password', { password: 'wrong wrong', next: 'another password' })).error).toMatch(/not your current/);
    expect((await rpc(a.token, 'change_password', { password: pw, next: 'another password' })).ok).toBe(true);
    expect((await rpc(b.token, 'me')).me).toBeNull(); expect((await rpc(a.token, 'me')).me).not.toBeNull(); expect((await rpc(b.token, 'log_in', { username: 'mira', password: 'another password' })).ok).toBe(true);
  });
  it('closing an account removes everything about it', async () => {
    const a = await guest('mira'), b = await guest('oren'); await befriend(a, b); await a.ask('write', { to: b.id, text: 'hello' }); await a.ask('say', { text: 'hi all' });
    expect((await a.ask('close_account', { password: 'not it at all' })).ok).toBe(false); expect((await a.ask('close_account', { password: pw })).ok).toBe(true); await b.next('left', (id) => id === a.id);
    for (const t of ['users', 'profiles', 'sessions', 'messages', 'conversations', 'acquaintances', 'places']) expect(JSON.stringify(await sql(`select * from cafe.${t}`)), t).not.toMatch(/mira|hello|hi all/i);
    expect((await a.ask('me')).me).toBeNull();
  });
  it('keeps profile changes and cleans what is written', async () => {
    const a = await account('mira');
    const r = await rpc(a.token, 'save_me', { name: '  Mira \u202e K ', bio: 'one\n\n\n\ntwo', interests: ['tea', 'tea', ' maps '], presence: 'dnd', takesRequests: false, look: { ...look, hair: 3 } });
    expect(r.me).toMatchObject({ name: 'Mira K', bio: 'one\n\ntwo', interests: ['tea', 'maps'], presence: 'dnd', takesRequests: false, look: { hair: 3 } });
    expect((await rpc(a.token, 'save_me', { presence: 'constructor' })).ok).toBe(false); expect((await rpc(a.token, 'save_me', { interests: [{}] })).ok).toBe(false);
  });
});

it('the browser and the database clean text in the same way', async () => {
  for (const [t, n, lines] of [[' e\u0301 👩‍🍳  ok ', 20, false], ['👋'.repeat(21), 20, false], ['a\u0007b\u200bc', 9, false], ['x\n\n\n\n\ny     z\t\t\tw', 30, true], ['   ', 5, false], ['y'.repeat(100), 20, true]] as const) expect((await sql('select cafe.tidy($1::jsonb, $2, $3) as t', [JSON.stringify(t), n, lines]))[0].t, JSON.stringify(t)).toBe(tidy(t, n, lines));
  expect(tidy(' e\u0301 👩‍🍳  ok ', 20)).toBe('é 👩‍🍳 ok'); expect(tidy({}, 5)).toBeNull();
});
