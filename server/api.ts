import { randomInt } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isLook } from '../src/config/avatar';
import { LIMITS, passwordProblem, presences, reasons, roomCode, tidy, usernameProblem, type Me, type Reason } from '../src/net/protocol';
import { checkPassword, cookieFor, decoy, hashPassword, hashToken, newToken, tokenFrom } from './accounts';
import { SESSION_DAYS, type Account, type Db } from './db';
import { limiter } from './limits';
import type { Rooms } from './rooms';

class Refusal extends Error { constructor(readonly status: number, message: string) { super(message); } }
type Body = Record<string, unknown>;
const MAX_BODY = 16 * 1024, ROOMS_EACH = 5, ROOM_SIZE = 12;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export interface ApiOptions { trustProxy?: boolean; signups?: number }

export const sameOrigin = (req: IncomingMessage) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };

async function readBody(req: IncomingMessage): Promise<Body> {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new Refusal(415, 'Send JSON.');
  const parts: Buffer[] = []; let size = 0;
  for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BODY) throw new Refusal(413, 'That is too long.'); parts.push(c as Buffer); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown; if (v && typeof v === 'object' && !Array.isArray(v)) return v as Body; } catch { /* falls through */ }
  throw new Refusal(400, 'That request could not be read.');
}
const text = (v: unknown, max: number, what: string, lines = false) => { const t = tidy(v, max, lines); if (t === null) throw new Refusal(400, `${what} can be at most ${max} characters.`); return t; };
function need(ok: unknown, status: number, message: string): asserts ok { if (!ok) throw new Refusal(status, message); }
const own = (a: Account): Me => ({ id: a.id, username: a.username, name: a.name, status: a.status, presence: a.presence, bio: a.bio, interests: a.interests, takesRequests: a.takesRequests, look: a.look });

/** Accounts, rooms, blocks and reports. Everything that happens inside a room goes over the socket instead. */
export function openApi(db: Db, rooms: Rooms, { trustProxy = false, signups = 8 }: ApiOptions = {}) {
  const signupRate = limiter(signups, 300_000), loginRate = limiter(6, 30_000), addressRate = limiter(40, 3000), changeRate = limiter(20, 2000), passwordRate = limiter(5, 30_000), reportRate = limiter(5, 600_000), codeRate = limiter(15, 10_000);
  const limits = [signupRate, loginRate, addressRate, changeRate, passwordRate, reportRate, codeRate];
  const forwarded = (req: IncomingMessage, h: string) => (trustProxy ? String(req.headers[h] ?? '').split(',').pop()!.trim() : '');
  const address = (req: IncomingMessage) => forwarded(req, 'x-forwarded-for') || req.socket.remoteAddress || '?';
  const secure = (req: IncomingMessage) => forwarded(req, 'x-forwarded-proto') === 'https' || 'encrypted' in req.socket;

  async function answer(req: IncomingMessage, res: ServerResponse, path: string): Promise<unknown> {
    const method = req.method ?? 'GET', at = `${method} ${path}`;
    if (method !== 'GET') need(sameOrigin(req), 403, 'That request came from another site.');
    const token = tokenFrom(req.headers.cookie), session = token ? hashToken(token) : '', user = session ? db.sessionUser(session) : null;
    const sessionCookie = (t: string | null) => res.setHeader('Set-Cookie', cookieFor(t, secure(req), SESSION_DAYS));
    const start = (id: number) => { if (session) db.dropSession(session); const t = newToken(); db.addSession(hashToken(t), id); sessionCookie(t); return { me: own(db.account(id)!), rooms: mine(id) }; };
    const mine = (id: number) => db.roomsOf(id).map(rooms.info);

    if (at === 'GET /me') return { me: user ? own(db.account(user)!) : null, rooms: user ? mine(user) : [], inside: rooms.publicCount() };
    if (at === 'POST /signup') {
      const b = await readBody(req);
      const u = usernameProblem(b.username), p = passwordProblem(b.password); need(!u, 400, u ?? ''); need(!p, 400, p ?? '');
      const username = b.username as string, password = b.password as string, name = text(b.name, LIMITS.name, 'Your name') || username;
      need(password.toLowerCase() !== username.toLowerCase(), 400, 'Choose a password that is not your username.');
      need(isLook(b.look), 400, 'That look cannot be worn.');
      need(!db.userByName(username), 409, 'That username is taken. Try another.');
      need(signupRate.take(address(req)), 429, 'Too many new accounts from here. Try again in a few minutes.');
      const hash = await hashPassword(password);
      try { return start(db.createUser(username, hash, name, b.look)); } catch (e) { if (String((e as { code?: string }).code).startsWith('SQLITE_CONSTRAINT')) throw new Refusal(409, 'That username is taken. Try another.'); throw e; }
    }
    if (at === 'POST /login') {
      const b = await readBody(req), username = String(b.username ?? '').slice(0, 40), password = String(b.password ?? '').slice(0, LIMITS.password + 1);
      need(addressRate.take(address(req)) && loginRate.take(`${address(req)} ${username.toLowerCase()}`), 429, 'Too many tries. Wait half a minute, then try again.');
      const u = db.userByName(username), good = await checkPassword(password, u?.password ?? (await decoy));
      need(u && good, 401, 'That username and password do not match.');
      return start(u.id);
    }
    if (at === 'POST /logout') { if (user) { db.dropSession(session); rooms.drop(user, (s) => s === session); } sessionCookie(null); return {}; }

    need(user, 401, 'Log in first.');
    if (at === 'PATCH /me') {
      const b = await readBody(req), a = db.account(user)!;
      need(changeRate.take(user), 429, 'Too many changes at once. Wait a moment.');
      if ('look' in b) { need(isLook(b.look), 400, 'That look cannot be worn.'); db.saveLook(user, b.look); }
      const next = { ...a };
      if ('name' in b) { next.name = text(b.name, LIMITS.name, 'Your name'); need(next.name, 400, 'People need something to call you.'); }
      if ('status' in b) next.status = text(b.status, LIMITS.status, 'Your status');
      if ('bio' in b) next.bio = text(b.bio, LIMITS.bio, 'Your introduction', true);
      if ('interests' in b) { need(Array.isArray(b.interests) && b.interests.length <= LIMITS.interests, 400, `Choose up to ${LIMITS.interests} interests.`); next.interests = [...new Set((b.interests as unknown[]).map((i) => text(i, LIMITS.interest, 'An interest')).filter(Boolean))]; }
      if ('presence' in b) { need(typeof b.presence === 'string' && Object.hasOwn(presences, b.presence), 400, 'That is not something you can be.'); next.presence = b.presence as Me['presence']; }
      if ('takesRequests' in b) { need(typeof b.takesRequests === 'boolean', 400, 'Choose yes or no.'); next.takesRequests = b.takesRequests; }
      db.saveProfile(user, next); rooms.refresh(user);
      return { me: own(db.account(user)!) };
    }
    if (at === 'POST /password' || at === 'DELETE /me') {
      const b = await readBody(req); need(passwordRate.take(user), 429, 'Too many tries. Wait half a minute, then try again.');
      need(await checkPassword(String(b.password ?? '').slice(0, LIMITS.password + 1), db.userById(user)!.password), 403, 'That is not your current password.');
      if (method === 'DELETE') { rooms.drop(user); db.deleteUser(user); sessionCookie(null); return {}; }
      const p = passwordProblem(b.next); need(!p, 400, p ?? '');
      db.setPassword(user, await hashPassword(b.next as string)); db.dropOtherSessions(user, session); rooms.drop(user, (s) => s !== session);
      return {};
    }
    if (at === 'POST /rooms') {
      const b = await readBody(req), name = text(b.name, LIMITS.roomName, 'The name'); need(name, 400, 'Give the room a name.');
      need(db.roomsOf(user).length < ROOMS_EACH, 409, `You can keep ${ROOMS_EACH} rooms. Close one first.`); need(changeRate.take(user), 429, 'Too many changes at once. Wait a moment.');
      let code = newCode(); while (db.room(code)) code = newCode();
      return { room: rooms.info(db.addRoom(code, name, 'private', ROOM_SIZE, user)) };
    }
    const [, kind, arg] = /^\/(rooms|blocks)\/([\w-]{1,12})$/.exec(path) ?? [];
    if (kind === 'rooms') {
      const code = roomCode(arg), row = code ? db.room(code) : undefined;
      if (method === 'GET') { need(row || codeRate.take(user), 429, 'Too many wrong codes. Wait a minute, then try again.'); need(row, 404, 'No room has that code. Check it with whoever sent it.'); return { room: rooms.info(row) }; }
      if (method === 'DELETE') { need(row && row.owner_id === user, 404, 'That is not a room of yours.'); need(!rooms.info(row).count, 409, 'Somebody is still inside.'); db.dropRoom(row.code, user); return {}; }
    }
    if (at === 'GET /blocks') return { blocks: db.blockedBy(user) };
    if (at === 'POST /blocks') { const id = Number((await readBody(req)).id); need(Number.isInteger(id) && id !== user && db.userById(id), 404, 'No such person.'); db.block(user, id); rooms.part(user, id); return {}; }
    if (kind === 'blocks' && method === 'DELETE') { db.unblock(user, Number(arg)); return {}; }
    if (at === 'POST /reports') {
      const b = await readBody(req), id = Number(b.id), detail = text(b.detail ?? '', LIMITS.report, 'The report', true);
      need(typeof b.reason === 'string' && Object.hasOwn(reasons, b.reason), 400, 'Choose what is wrong.'); need(Number.isInteger(id) && id !== user && db.userById(id), 404, 'No such person.');
      need(reportRate.take(user), 429, 'You have sent several reports. Wait a little before sending more.');
      db.report(user, id, b.reason as Reason, detail, rooms.roomIdOf(user)); return {};
    }
    throw new Refusal(404, 'There is nothing here.');
  }

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    let status = 200, body: unknown;
    try { body = await answer(req, res, new URL(req.url!, 'http://x').pathname.replace(/^\/api/, '')); }
    catch (e) { if (e instanceof Refusal) { status = e.status; body = { error: e.message }; } else { console.error('Request failed', e); status = 500; body = { error: 'Something went wrong here. Try again.' }; } }
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body));
  };
  return { handle, close: () => { for (const l of limits) l.stop(); } };
}
