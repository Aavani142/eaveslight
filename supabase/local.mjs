// A small stand-in for a Supabase project, for work on this computer: sign-in, the database and live channels.
// The database is real Postgres (PGlite) running the same files from supabase/migrations, under the same roles
// and row security, and it speaks the protocol the Supabase browser library expects. It is not for the internet.
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { WebSocketServer } from 'ws';

const HOUR = 3600;
/** The parts of a Supabase project that exist before any migration runs. */
const project = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; create schema auth; create schema realtime;
  create table auth.users (id uuid primary key, is_anonymous boolean not null default false, created_at timestamptz not null default now());
  create table auth.refresh_tokens (token text primary key, user_id uuid not null references auth.users on delete cascade);
  create table public.local_setup (name text primary key, value text);
  create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  create table realtime.messages (id uuid not null default gen_random_uuid(), topic text not null, extension text not null, payload jsonb, event text, private boolean default false, inserted_at timestamptz not null default now());
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$
    declare i uuid := gen_random_uuid(); begin
      insert into realtime.messages (id, payload, event, topic, private, extension) values (i, payload, event, topic, private, 'broadcast'); perform pg_notify('news', i::text); end $$;
  grant usage on schema auth, realtime to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated; grant execute on function realtime.topic() to anon, authenticated;
  grant select, insert on realtime.messages to anon, authenticated; revoke all on public.local_setup from public;`;

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** Two programs with the same database folder open would damage it. When Vite restarts itself, the new one waits for the old one to close. */
const open = (globalThis.__eaveslightLocal ??= new Map());
async function claim(dir) {
  await open.get(dir)?.close();
  const note = `${dir}.in-use`; let pid = 0; try { pid = Number(readFileSync(note, 'utf8')); } catch { /* nobody has it */ }
  if (pid && pid !== process.pid && alive(pid)) throw new Error(`The local database in ${dir} is already open in another program (process ${pid}). Close that one first, or set EAVESLIGHT_DB to another folder.`);
  writeFileSync(note, String(process.pid)); return () => { open.delete(dir); rmSync(note, { force: true }); };
}

/** Attach it to an HTTP server. `dir` keeps the data; without it everything is gone when it closes. */
export async function openLocal(http, { dir, migrations = 'supabase/migrations', log = console.error } = {}) {
  if (dir) mkdirSync(dirname(dir), { recursive: true });
  const release = dir ? await claim(dir) : () => undefined;
  const db = new PGlite({ dataDir: dir, extensions: { pgcrypto } });
  await db.waitReady;
  if (!(await db.query("select to_regclass('public.local_setup') as t")).rows[0].t) {
    await db.exec(project); await db.query('insert into public.local_setup values ($1, $2)', ['secret', randomBytes(32).toString('hex')]);
  }
  const done = new Set((await db.query('select name from public.local_setup')).rows.map((r) => r.name));
  for (const f of readdirSync(migrations).filter((n) => n.endsWith('.sql')).sort()) if (!done.has(f)) await db.transaction(async (tx) => { await tx.exec(readFileSync(join(migrations, f), 'utf8')); await tx.query('insert into public.local_setup values ($1, null)', [f]); });
  const secret = (await db.query("select value from public.local_setup where name = 'secret'")).rows[0].value;

  /* ---- sign-in ---- */
  const seal = (s) => createHmac('sha256', secret).update(s).digest('base64url');
  const tokenFor = (id) => { const now = Math.floor(Date.now() / 1000), body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', aud: 'authenticated', is_anonymous: true, session_id: randomUUID(), iat: now, exp: now + HOUR })}`; return `${body}.${seal(body)}`; };
  const claims = (t) => { const [h, p, s] = String(t ?? '').split('.'); if (!s) return null; const want = Buffer.from(seal(`${h}.${p}`)), got = Buffer.from(s); if (want.length !== got.length || !timingSafeEqual(want, got)) return null; const c = JSON.parse(Buffer.from(p, 'base64url').toString()); return c.exp > Date.now() / 1000 ? c : null; };
  const user = (id) => ({ id, aud: 'authenticated', role: 'authenticated', email: '', phone: '', is_anonymous: true, app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString() });
  const session = async (id) => { const refresh = randomBytes(12).toString('hex'); await db.query('insert into auth.refresh_tokens values ($1, $2)', [refresh, id]); return { access_token: tokenFor(id), token_type: 'bearer', expires_in: HOUR, expires_at: Math.floor(Date.now() / 1000) + HOUR, refresh_token: refresh, user: user(id) }; };

  /** Runs something as the role and person a token stands for. */
  const as = (who, headers, f) => db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)", [JSON.stringify(who ?? { role: 'anon' }), JSON.stringify(headers)]);
    await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`); return f(tx);
  });
  async function web(req, res) {
    const url = new URL(req.url, 'http://x'), at = `${req.method} ${url.pathname}`;
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization', 'Access-Control-Allow-Methods': '*' };
    const send = (status, body) => { res.writeHead(status, { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (req.method === 'OPTIONS') return send(200);
    try {
      const parts = []; let size = 0; for await (const c of req) { size += c.length; if (size > 1e6) return send(413, { message: 'Too long' }); parts.push(c); }
      let body = {}; try { body = parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {}; } catch { return send(400, { message: 'Not JSON' }); }
      const bearer = String(req.headers.authorization ?? '').replace(/^Bearer /i, ''), who = claims(bearer);
      if (at === 'POST /auth/v1/signup') { const id = randomUUID(); await db.query('insert into auth.users (id, is_anonymous) values ($1, true)', [id]); return send(200, await session(id)); }
      if (at === 'POST /auth/v1/token') { const r = await db.query('delete from auth.refresh_tokens where token = $1 returning user_id', [String(body.refresh_token)]); return r.rows[0] ? send(200, await session(r.rows[0].user_id)) : send(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }); }
      if (at === 'POST /auth/v1/logout') return send(204);
      if (at === 'GET /auth/v1/user') return who ? send(200, user(who.sub)) : send(401, { message: 'No session' });
      if (at === 'POST /rest/v1/rpc/cafe') {
        if (bearer.split('.').length === 3 && !who) return send(401, { code: 'PGRST301', message: 'JWT expired' });
        try { return send(200, (await as(who, { 'x-forwarded-for': req.socket.remoteAddress }, (tx) => tx.query('select public.cafe($1, $2::jsonb, $3) as v', [String(body.what), JSON.stringify(body.q ?? {}), String(body.win ?? '')]))).rows[0].v); }
        catch (e) { log(`Database: ${body.what}: ${e.message} ${e.where ?? ''}`); return send(400, { code: e.code, message: e.message }); }
      }
      return send(404, { message: 'Not found' });
    } catch (e) { log(e); if (!res.headersSent) send(500, { message: 'Local stand-in failed' }); }
  }

  /* ---- live channels ---- */
  const topics = new Map(); // topic -> Map(socket -> { write, ref })
  const count = { sent: 0 };
  const allowed = (who, topic) => db.transaction(async (tx) => {
    const id = randomUUID(); await tx.query("insert into realtime.messages (id, topic, extension) values ($1, $2, 'broadcast')", [id, topic]);
    await tx.query("select set_config('request.jwt.claims', $1, true), set_config('realtime.topic', $2, true)", [JSON.stringify(who), topic]); await tx.exec('set local role authenticated');
    const read = (await tx.query('select 1 from realtime.messages where id = $1', [id])).rows.length > 0;
    await tx.exec('savepoint s'); let write = true; try { await tx.query("insert into realtime.messages (topic, extension) values ($1, 'broadcast')", [topic]); } catch { write = false; await tx.exec('rollback to savepoint s'); }
    await tx.rollback(); return { read, write };
  });
  const push = (ws, join, ref, topic, event, payload) => { if (ws.readyState === 1) ws.send(JSON.stringify([join, ref, topic, event, payload])); };
  const cast = (topic, event, payload, from) => { count.sent++; for (const [ws, m] of topics.get(topic) ?? []) if (ws !== from) { count.sent++; push(ws, m.ref, null, topic, 'broadcast', { type: 'broadcast', event, payload }); } };
  const leave = (ws, topic) => { const t = topics.get(topic); t?.delete(ws); if (t && !t.size) topics.delete(topic); };
  /** Channel messages arrive as text, or packed: kind, four lengths, encoding, then the fields. */
  const read = (data, binary) => {
    if (!binary) return JSON.parse(data.toString());
    let at = 7; const [, a, b, c, d, e] = data, take = (n) => data.subarray(at, (at += n)).toString(); const join = take(a), ref = take(b), topic = take(c), event = take(d); take(e);
    return [join, ref, topic, 'broadcast', { type: 'broadcast', event, payload: JSON.parse(data.subarray(at).toString()) }];
  };
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  wss.on('connection', (ws) => {
    ws.on('close', () => { for (const t of [...topics.keys()]) leave(ws, t); });
    ws.on('error', () => undefined);
    ws.on('message', async (data, binary) => {
      try {
        const [join, ref, topic, event, payload] = read(data, binary), name = topic.replace(/^realtime:/, ''), ok = (status, response = {}) => push(ws, join, ref, topic, 'phx_reply', { status, response });
        if (event === 'heartbeat' || event === 'access_token') return void (event === 'heartbeat' && ok('ok'));
        if (event === 'phx_leave') { leave(ws, topic); return ok('ok'); }
        if (event === 'phx_join') {
          const who = claims(payload.access_token), may = who && payload.config?.private ? await allowed(who, name) : null;
          if (!may?.read && !may?.write) return ok('error', { reason: `Unauthorized: You do not have permissions to read from this Channel topic: ${name}` });
          if (!topics.has(topic)) topics.set(topic, new Map()); topics.get(topic).set(ws, { ref: join, ...may });
          return ok('ok', { postgres_changes: [] });
        }
        if (event === 'broadcast' && topics.get(topic)?.get(ws)?.write) cast(topic, payload.event, payload.payload, ws);
      } catch (e) { log(e); }
    });
  });
  const upgrade = (req, socket, head) => { if (new URL(req.url, 'http://x').pathname === '/realtime/v1/websocket') wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws)); };
  http.on('upgrade', upgrade);
  await db.listen('news', async (id) => { try { const { rows: [m] } = await db.query('delete from realtime.messages where id = $1 returning topic, event, payload', [id]); if (m) cast(`realtime:${m.topic}`, m.event, { ...m.payload, id }); } catch (e) { if (!db.closed) log(e); } });

  let closing = null;
  const it = {
    db, web, count,
    isMine: (url) => /^\/(auth|rest)\/v1\//.test(url ?? ''),
    close: () => (closing ??= (async () => { http.off('upgrade', upgrade); for (const ws of wss.clients) ws.terminate(); wss.close(); await db.close(); release(); })()),
  };
  if (dir) open.set(dir, it);
  return it;
}
