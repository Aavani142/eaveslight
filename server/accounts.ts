import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 32768, r = 8, p = 1, KEY = 32, maxmem = 96 * 1024 * 1024;
const derive = (password: string, salt: Buffer, cost: number) => new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, KEY, { N: cost, r, p, maxmem }, (e, k) => (e ? no(e) : ok(k))));

/** scrypt with its own salt per password; the cost is stored so it can be raised later. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString('base64')}$${(await derive(password, salt, N)).toString('base64')}`;
}
export async function checkPassword(password: string, stored: string) {
  const [kind, cost, salt, key] = stored.split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(key, 'base64'), got = await derive(password, Buffer.from(salt, 'base64'), Number(cost));
  return want.length === got.length && timingSafeEqual(want, got);
}
/** Compared against when a username does not exist, so that takes as long as a wrong password. */
export const decoy = hashPassword(randomBytes(12).toString('hex'));

export const newToken = () => randomBytes(32).toString('base64url');
/** Only this is stored: a stolen database does not contain anyone's session. */
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export const COOKIE = 'eaveslight_session';
export const tokenFrom = (cookie: string | undefined) => { const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,60})(?:;|$)`).exec(cookie ?? ''); return m ? m[1] : null; };
export const cookieFor = (token: string | null, secure: boolean, days: number) => `${COOKIE}=${token ?? ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? days * 86400 : 0}${secure ? '; Secure' : ''}`;
