import type { Look } from '../config/avatar';
import type { TimeOfDay } from '../config/timeOfDay';
import type { Gesture } from '../character/gestures';

/** Everything the browser and the server have agreed on: shapes, limits and checks. */
export const LIMITS = { message: 280, bio: 160, interests: 6, interest: 24, status: 60, name: 24, roomName: 32, report: 400, password: 200 } as const;
/** Movement is sent and passed on this often, in milliseconds. */
export const BEAT = 80;
/** Metres. You can speak to someone this near, and a conversation lets go of you beyond the second. */
export const NEAR = 3.2, OUT_OF_EARSHOT = 5.5;
export const TALK_SIZE = 6;
export const HALL = 'HALL';

export type Presence = 'available' | 'away' | 'dnd';
export const presences: Record<Presence, string> = { available: 'Available', away: 'Away', dnd: 'Do not disturb' };
export const reasons = { rude: 'Rude or hurtful', spam: 'Spam or advertising', name: 'Name or profile is not all right', unsafe: 'Makes me feel unsafe', other: 'Something else' } as const;
export type Reason = keyof typeof reasons;

/** What anyone in the room can see of you. */
export interface Visitor { id: number; username: string; name: string; status: string; presence: Presence; look: Look; x: number; z: number; h: number; speed: number; seat: string | null; stand: { x: number; z: number } | null; here: boolean }
/** What your card shows when someone asks for it. */
export interface Card { id: number; username: string; name: string; status: string; presence: Presence; bio: string; interests: string[]; known: boolean; blocked: boolean; takesRequests: boolean }
/** Your own account, sent only to you. */
export interface Me { id: number; username: string; name: string; status: string; presence: Presence; bio: string; interests: string[]; takesRequests: boolean; look: Look }
export interface RoomInfo { code: string; name: string; kind: 'public' | 'private'; capacity: number; count: number }
export interface Mood { time: TimeOfDay; raining: boolean; music: boolean }
export interface Line { id: number; from: number; name: string; text: string; at: number }
export interface Talk { id: string; members: { id: number; name: string }[] }
export interface Letter { id: number; mine: boolean; text: string; at: number }
export interface Thread { with: { id: number; name: string; username: string }; last: string; at: number; unread: number; open: boolean }
export interface Arrival { you: number; room: RoomInfo; people: Visitor[]; lines: Line[]; mood: Mood; at: { x: number; z: number; h: number; seat: string | null; stand: { x: number; z: number } | null } }
/** id, x, z, heading, speed */
export type Step = [number, number, number, number, number];

export type Answer<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };
type Ack<T = unknown> = (a: Answer<T>) => void;

export interface ToServer {
  join: (q: { code: string }, ack: Ack<{ arrival: Arrival }>) => void;
  leave: (ack?: Ack) => void;
  move: (s: [number, number, number, number]) => void;
  sit: (q: { seat: string }, ack: Ack<{ stand: { x: number; z: number } }>) => void;
  rise: (ack: Ack) => void;
  gesture: (g: Gesture) => void;
  mood: (m: Partial<Mood>) => void;
  presence: (p: Presence) => void;
  say: (q: { text: string }, ack: Ack) => void;
  card: (q: { id: number }, ack: Ack<{ card: Card }>) => void;
  ask: (q: { to: number }, ack: Ack) => void;
  answer: (q: { from: number; yes: boolean }, ack: Ack) => void;
  talk: (q: { text: string }, ack: Ack) => void;
  hush: (ack?: Ack) => void;
  threads: (ack: Ack<{ threads: Thread[] }>) => void;
  letters: (q: { with: number }, ack: Ack<{ letters: Letter[] }>) => void;
  write: (q: { to: number; text: string }, ack: Ack<{ letter: Letter }>) => void;
}
export interface ToBrowser {
  arrived: (v: Visitor) => void;
  left: (id: number) => void;
  away: (q: { id: number; here: boolean }) => void;
  steps: (s: Step[]) => void;
  sat: (q: { id: number; seat: string; stand: { x: number; z: number } }) => void;
  rose: (q: { id: number; x: number; z: number }) => void;
  put: (q: { x: number; z: number; h: number }) => void;
  gestured: (q: { id: number; g: Gesture }) => void;
  changed: (q: { id: number; name: string; status: string; presence: Presence; look: Look }) => void;
  mood: (m: Mood) => void;
  said: (l: Line) => void;
  asked: (q: { from: number; name: string }) => void;
  declined: (q: { by: number; name: string }) => void;
  talking: (t: Talk | null, why?: string) => void;
  heard: (l: Line) => void;
  letter: (q: { from: number; name: string; letter: Letter }) => void;
  elsewhere: () => void;
}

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
