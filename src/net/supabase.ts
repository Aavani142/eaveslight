import { createClient, RealtimeClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { Answer, Request, Steps } from './protocol';

/**
 * The line to Supabase, and the only file that knows it is Supabase. Everything asked of the database goes through one function there,
 * `public.cafe`; news comes back over private live channels. 'self' means the stand-in that `npm run dev` runs on the same address.
 */
const address = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || (import.meta.env.DEV ? 'self' : '');
const url = address === 'self' ? (typeof location === 'undefined' ? 'http://localhost' : location.origin) : address.replace(/\/+$/, '');
const key = address === 'self' ? 'local' : ((import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? '');
export const configured = !!url && !!key;
/** One per window: the newest window of an account is the one that counts. */
const win = typeof crypto === 'undefined' ? '' : Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

let made: SupabaseClient | null = null, token: string | null = null;
function client() {
  if (made) return made;
  made = createClient(url, key, { auth: { storageKey: 'eaveslight-session', detectSessionInUrl: false } });
  made.auth.onAuthStateChange((_, s) => { token = s?.access_token ?? null; });
  return made;
}
/** Supabase gives this browser an identity of its own; which account that belongs to is decided by the username and password. */
export async function signedIn() {
  const { data } = await client().auth.getSession(); if (data.session) return true;
  const { error } = await client().auth.signInAnonymously(); if (error) console.warn('Supabase sign-in failed:', error.message);
  return !error;
}
export const signOut = async () => { await client().auth.signOut({ scope: 'local' }).catch(() => undefined); };

const unreachable = { ok: false as const, error: 'The café cannot be reached. Check your connection.', lost: true };
/** These say when they happened, or do not mind, so they need not wait for the one before. */
const anyTime = new Set<Request>(['step', 'beat', 'me']);
let queue: Promise<unknown> = Promise.resolve();
/** Ask the database something. Always resolves; `lost` means nobody answered. Requests arrive in the order they were made. */
export function ask<T = object>(what: Request, q: unknown = {}): Promise<Answer<T> & { lost?: boolean }> {
  if (!configured) return Promise.resolve(unreachable);
  const go = async (): Promise<Answer<T> & { lost?: boolean }> => {
    try {
      const { data, error, status } = await client().rpc('cafe', { what, q, win }).abortSignal(AbortSignal.timeout(8000));
      if (!error) return data as Answer<T>;
      return status >= 400 && status < 500 ? { ok: false, error: 'Something went wrong. Try again.', lost: status === 429 } : unreachable;
    } catch { return unreachable; }
  };
  if (anyTime.has(what)) return go();
  const mine = queue.then(go); queue = mine; return mine;
}
/** Said while the page is closing, when there is no time to wait for an answer. */
export function lastWord(what: Request) {
  if (token) void fetch(`${url}/rest/v1/rpc/cafe`, { method: 'POST', keepalive: true, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ what, q: {}, win }) }).catch(() => undefined);
}

export interface Wire { walkAs: (pass: string) => void; walk: (s: Steps) => void; follow: (people: { id: number; pass: string }[]) => void; close: () => void }
/** Opens this window's own channel. Resolves to the line, or to what went wrong. */
export async function openLine(on: { hear: (ev: string, room: number, args: unknown[]) => void; follow: (id: number, s: Steps) => void; lost: () => void }): Promise<Wire | string> {
  const { data } = await client().auth.getSession(); if (!data.session) return 'Log in again to come in.';
  // a connection of its own, so that an old one can simply be dropped
  const live = new RealtimeClient(`${url.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: key }, worker: true, heartbeatIntervalMs: 15_000, accessToken: async () => (await client().auth.getSession()).data.session?.access_token ?? null });
  await live.setAuth();
  const priv = (topic: string) => live.channel(topic, { config: { private: true, broadcast: { self: false } } });
  const others = new Map<string, RealtimeChannel>(); let own: RealtimeChannel | null = null, ready = false, closed = false;
  const close = () => { closed = true; void live.disconnect(); };
  const desk = priv(`desk:${data.session.user.id}:${win}`).on('broadcast', { event: '*' }, (m) => { const p = m.payload as { r: number; a: unknown[] }; if (!closed && Array.isArray(p?.a)) on.hear(m.event, p.r, p.a); });
  const ok = await new Promise<boolean>((done) => {
    const t = setTimeout(() => done(false), 9000); let refused = 0;
    // a project nobody has visited for a while refuses the first try while it wakes up; the channel tries again by itself after 1 and 2 seconds
    desk.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); ready = true; done(true); } else if (!closed) { if (ready) on.lost(); else if (s !== 'CHANNEL_ERROR' || ++refused > 2) { clearTimeout(t); done(false); } } });
  });
  if (!ok) { close(); return 'The café cannot be reached. Check your connection.'; }
  return {
    close,
    walkAs: (pass) => { if (own?.subTopic === `walk:${pass}`) return; if (own) void live.removeChannel(own); own = priv(`walk:${pass}`); own.subscribe(); },
    walk: (s) => { if (own?.state === 'joined') void own.send({ type: 'broadcast', event: 'steps', payload: s }); },
    follow: (people) => {
      const now = new Set(people.map((p) => p.pass));
      for (const [pass, c] of others) if (!now.has(pass)) { others.delete(pass); void live.removeChannel(c); }
      for (const { id, pass } of people) if (!others.has(pass)) others.set(pass, priv(`walk:${pass}`).on('broadcast', { event: 'steps' }, (m) => { if (!closed) on.follow(id, m.payload as Steps); }).subscribe());
    },
  };
}

/** A clock that keeps time while the tab is in the background, where ordinary timers slow to one a minute. */
export function every(ms: number, f: () => void) {
  try {
    const src = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })), w = new Worker(src);
    w.onmessage = f; return () => { w.terminate(); URL.revokeObjectURL(src); };
  } catch { const t = setInterval(f, ms); return () => clearInterval(t); }
}
