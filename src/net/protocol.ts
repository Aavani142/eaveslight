import type { Look } from '../config/avatar';
import type { TimeOfDay } from '../config/timeOfDay';
import type { Gesture } from '../character/gestures';

/** Everything the browser and the database have agreed on: shapes, limits and checks. The database checks again: see supabase/migrations. */
export const LIMITS = { message: 280, bio: 160, interests: 6, interest: 24, status: 60, name: 24, roomName: 32, report: 400, password: 200 } as const;
/** Your place is noted this often while you move, and sent to the others in bundles this often: fewer messages, same path. Milliseconds. */
export const BEAT = 100, BUNDLE = 500;
/** How often the database hears where you are while you walk, and that you are still here at all. */
export const REPORT = 1000, KNOCK = 5000;
/** Metres. You can speak to someone this near, and a conversation lets go of you beyond the second. */
export const NEAR = 3.2, OUT_OF_EARSHOT = 5.5;
export const TALK_SIZE = 6;
export const HALL = 'HALL';

export type Presence = 'available' | 'away' | 'dnd';
export const presences: Record<Presence, string> = { available: 'Available', away: 'Away', dnd: 'Do not disturb' };
export const reasons = { rude: 'Rude or hurtful', spam: 'Spam or advertising', name: 'Name or profile is not all right', unsafe: 'Makes me feel unsafe', other: 'Something else' } as const;
export type Reason = keyof typeof reasons;

/** What anyone in the room can see of you. */
export interface Visitor { id: number; username: string; name: string; status: string; presence: Presence; look: Look; x: number; z: number; h: number; /** counts their steps, so late news can be told from new */ n: number; /** names the channel their steps come over */ pass: string; seat: string | null; stand: { x: number; z: number } | null; here: boolean }
/** What your card shows when someone asks for it. */
export interface Card { id: number; username: string; name: string; status: string; presence: Presence; bio: string; interests: string[]; known: boolean; blocked: boolean; takesRequests: boolean }
/** Your own account, sent only to you. */
export interface Me { id: number; username: string; name: string; status: string; presence: Presence; bio: string; interests: string[]; takesRequests: boolean; look: Look }
export interface RoomInfo { id: number; code: string; name: string; kind: 'public' | 'private'; capacity: number; count: number }
export interface Mood { time: TimeOfDay; raining: boolean; music: boolean }
export interface Line { id: number; from: number; name: string; text: string; at: number }
export interface Talk { id: string; members: { id: number; name: string }[] }
export interface Letter { id: number; mine: boolean; text: string; at: number }
export interface Thread { with: { id: number; name: string; username: string }; last: string; at: number; unread: number; open: boolean }
export interface Arrival { you: number; pass: string; room: RoomInfo; people: Visitor[]; lines: Line[]; mood: Mood; at: { x: number; z: number; h: number; seat: string | null; stand: { x: number; z: number } | null } }
export type Answer<T = unknown> = ({ ok: true } & T) | { ok: false; error: string; /** you are no longer signed in, or no longer inside */ out?: 'account' | 'room' };
/** Everything the database will do for a browser: see `cafe.handle` in supabase/migrations. */
export type Request = 'me' | 'sign_up' | 'log_in' | 'log_out' | 'save_me' | 'change_password' | 'close_account' | 'open_room' | 'close_room' | 'blocks' | 'block' | 'unblock' | 'report'
  | 'join' | 'leave' | 'beat' | 'step' | 'sit' | 'rise' | 'gesture' | 'mood' | 'presence' | 'say' | 'card' | 'ask' | 'answer' | 'talk' | 'hush' | 'threads' | 'letters' | 'write';

/** What the database tells the people in a room. */
export interface News {
  arrived: (v: Visitor) => void;
  left: (id: number) => void;
  away: (q: { id: number; here: boolean }) => void;
  /** where someone came to a stop */
  stood: (q: { id: number; x: number; z: number; h: number; n: number }) => void;
  sat: (q: { id: number; seat: string; stand: { x: number; z: number } }) => void;
  rose: (q: { id: number; x: number; z: number }) => void;
  gestured: (q: { id: number; g: Gesture }) => void;
  changed: (v: Visitor) => void;
  mood: (m: Mood) => void;
  said: (l: Line) => void;
  asked: (q: { from: number; name: string }) => void;
  declined: (q: { by: number; name: string }) => void;
  talking: (t: Talk | null, why?: string | null) => void;
  heard: (l: Line) => void;
  letter: (q: { from: number; name: string }) => void;
  elsewhere: () => void;
}
/** What a walking browser sends straight to the others: when it was sent, and each [milliseconds ago, x, z, heading] since last time. */
export interface Steps { n: number; t: number; s: [number, number, number, number][] }

/** One line of text as it will be stored: no control or invisible characters, no edges, no huge gaps. */
export const tidy = (v: unknown, max: number, lines = false): string | null => {
  if (typeof v !== 'string' || v.length > max * 4) return null;
  // eslint-disable-next-line no-control-regex
  let t = v.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ');
  t = lines ? t.replace(/\n{3,}/g, '\n\n').replace(/[ \t]{3,}/g, '  ') : t.replace(/\s+/g, ' ');
  t = t.trim();
  return [...t].length <= max ? t : null;
};
export const USERNAME = /^[a-z0-9][a-z0-9_]{2,19}$/i;
export const usernameProblem = (u: unknown) => (typeof u === 'string' && USERNAME.test(u) ? null : 'Usernames are 3 to 20 letters, numbers or underscores.');
export const passwordProblem = (p: unknown) => (typeof p !== 'string' || p.length < 8 ? 'Use at least 8 characters for the password.' : p.length > LIMITS.password ? 'That password is too long.' : null);
export const roomCode = (v: unknown) => (typeof v === 'string' && /^[A-Z0-9]{4,8}$/.test(v.toUpperCase()) ? v.toUpperCase() : null);
