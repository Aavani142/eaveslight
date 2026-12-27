import Database from 'better-sqlite3';
import { isLook, type Look } from '../src/config/avatar';
import type { Line, Presence, Reason } from '../src/net/protocol';

/** Each entry runs once, in order. Never edit one that has been released: add another. */
const migrations = [`
  CREATE TABLE users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(username) BETWEEN 3 AND 20),
    password TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL) WITHOUT ROWID;
  CREATE INDEX sessions_user ON sessions (user_id);
  CREATE INDEX sessions_expiry ON sessions (expires_at);
  CREATE TABLE profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 48),
    bio TEXT NOT NULL DEFAULT '', interests TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(interests)), status TEXT NOT NULL DEFAULT '',
    presence TEXT NOT NULL DEFAULT 'available' CHECK (presence IN ('available', 'away', 'dnd')), takes_requests INTEGER NOT NULL DEFAULT 1 CHECK (takes_requests IN (0, 1)));
  CREATE TABLE avatars (user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, look TEXT NOT NULL CHECK (json_valid(look)), updated_at INTEGER NOT NULL);
  CREATE TABLE rooms (
    id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('public', 'private')),
    capacity INTEGER NOT NULL CHECK (capacity BETWEEN 2 AND 24), owner_id INTEGER REFERENCES users ON DELETE SET NULL, created_at INTEGER NOT NULL);
  CREATE INDEX rooms_owner ON rooms (owner_id);
  CREATE TABLE visits (
    id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    joined_at INTEGER NOT NULL, left_at INTEGER);
  CREATE UNIQUE INDEX visits_one_at_a_time ON visits (user_id) WHERE left_at IS NULL;
  CREATE INDEX visits_room ON visits (room_id, left_at);
  CREATE TABLE acquaintances (
    low INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, high INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, since INTEGER NOT NULL,
    PRIMARY KEY (low, high), CHECK (low < high)) WITHOUT ROWID;
  CREATE INDEX acquaintances_high ON acquaintances (high);
  CREATE TABLE blocks (
    blocker INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, blocked INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, created_at INTEGER NOT NULL,
    PRIMARY KEY (blocker, blocked), CHECK (blocker <> blocked)) WITHOUT ROWID;
  CREATE INDEX blocks_blocked ON blocks (blocked);
  CREATE TABLE reports (
    id INTEGER PRIMARY KEY, reporter INTEGER REFERENCES users ON DELETE SET NULL, reported INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    reason TEXT NOT NULL CHECK (reason IN ('rude', 'spam', 'name', 'unsafe', 'other')), detail TEXT NOT NULL DEFAULT '', room_id INTEGER REFERENCES rooms ON DELETE SET NULL,
    created_at INTEGER NOT NULL, handled_at INTEGER);
  CREATE INDEX reports_open ON reports (handled_at, created_at);
  CREATE TABLE conversations (
    id INTEGER PRIMARY KEY, low INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, high INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, created_at INTEGER NOT NULL,
    low_read INTEGER NOT NULL DEFAULT 0, high_read INTEGER NOT NULL DEFAULT 0, UNIQUE (low, high), CHECK (low < high));
  CREATE INDEX conversations_high ON conversations (high);
  CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, room_id INTEGER REFERENCES rooms ON DELETE CASCADE, conversation_id INTEGER REFERENCES conversations ON DELETE CASCADE,
    sender_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1200), created_at INTEGER NOT NULL,
    CHECK ((room_id IS NULL) <> (conversation_id IS NULL)));
  CREATE INDEX messages_room ON messages (room_id, id) WHERE room_id IS NOT NULL;
  CREATE INDEX messages_conversation ON messages (conversation_id, id) WHERE conversation_id IS NOT NULL;
  CREATE INDEX messages_age ON messages (created_at) WHERE room_id IS NOT NULL;
`];

export interface UserRow { id: number; username: string; password: string }
export interface Account { id: number; username: string; name: string; bio: string; interests: string[]; status: string; presence: Presence; takesRequests: boolean; look: Look }
export interface RoomRow { id: number; code: string; name: string; kind: 'public' | 'private'; capacity: number; owner_id: number | null }
const DAY = 86_400_000;
export const SESSION_DAYS = 30, ROOM_TALK_HOURS = 12;

/** Every question the café asks its database. Nothing else writes SQL, so moving to another database means rewriting this file only. */
export function openDb(file: string) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON'); db.pragma('synchronous = NORMAL');
  const have = db.pragma('user_version', { simple: true }) as number;
  for (let v = have; v < migrations.length; v++) db.transaction(() => { db.exec(migrations[v]); db.pragma(`user_version = ${v + 1}`); })();

  const cache = new Map<string, Database.Statement>();
  const q = (sql: string) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = db.prepare(sql))); return s; };
  const pair = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);
  // whoever was inside when the server last stopped is not inside now
  q('UPDATE visits SET left_at = ? WHERE left_at IS NULL').run(Date.now());

  const api = {
    close: () => db.close(),
    raw: db,
    createUser: db.transaction((username: string, password: string, name: string, look: Look) => {
      const now = Date.now(), id = Number(q('INSERT INTO users (username, password, created_at, last_seen) VALUES (?, ?, ?, ?)').run(username, password, now, now).lastInsertRowid);
      q('INSERT INTO profiles (user_id, display_name) VALUES (?, ?)').run(id, name);
      q('INSERT INTO avatars (user_id, look, updated_at) VALUES (?, ?, ?)').run(id, JSON.stringify(look), now);
      return id;
    }),
    userByName: (username: string) => q('SELECT id, username, password FROM users WHERE username = ?').get(username) as UserRow | undefined,
    userById: (id: number) => q('SELECT id, username, password FROM users WHERE id = ?').get(id) as UserRow | undefined,
    setPassword: (id: number, password: string) => { q('UPDATE users SET password = ? WHERE id = ?').run(password, id); },
    deleteUser: (id: number) => { q('DELETE FROM users WHERE id = ?').run(id); },
    seen: (id: number) => { q('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), id); },

    account: (id: number): Account | null => {
      const r = q('SELECT u.id, u.username, p.display_name AS name, p.bio, p.interests, p.status, p.presence, p.takes_requests, a.look FROM users u JOIN profiles p ON p.user_id = u.id JOIN avatars a ON a.user_id = u.id WHERE u.id = ?').get(id) as Record<string, string | number> | undefined;
      if (!r) return null;
      const look = JSON.parse(r.look as string) as unknown;
      if (!isLook(look)) throw new Error(`Stored look is not valid for user ${id}`);
      return { id: r.id as number, username: r.username as string, name: r.name as string, bio: r.bio as string, interests: JSON.parse(r.interests as string) as string[], status: r.status as string, presence: r.presence as Presence, takesRequests: !!r.takes_requests, look };
    },
    saveProfile: (id: number, p: { name: string; bio: string; interests: string[]; status: string; presence: Presence; takesRequests: boolean }) => { q('UPDATE profiles SET display_name = ?, bio = ?, interests = ?, status = ?, presence = ?, takes_requests = ? WHERE user_id = ?').run(p.name, p.bio, JSON.stringify(p.interests), p.status, p.presence, p.takesRequests ? 1 : 0, id); },
    setPresence: (id: number, p: Presence) => { q('UPDATE profiles SET presence = ? WHERE user_id = ?').run(p, id); },
    saveLook: (id: number, look: Look) => { q('UPDATE avatars SET look = ?, updated_at = ? WHERE user_id = ?').run(JSON.stringify(look), Date.now(), id); },

    addSession: (hash: string, userId: number) => { const now = Date.now(); q('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(hash, userId, now, now + SESSION_DAYS * DAY); },
    sessionUser: (hash: string) => (q('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now()) as { user_id: number } | undefined)?.user_id ?? null,
    dropSession: (hash: string) => { q('DELETE FROM sessions WHERE token_hash = ?').run(hash); },
    dropOtherSessions: (userId: number, keep: string) => { q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(userId, keep); },

    room: (code: string) => q('SELECT id, code, name, kind, capacity, owner_id FROM rooms WHERE code = ?').get(code) as RoomRow | undefined,
    publicRooms: () => q("SELECT id, code, name, kind, capacity, owner_id FROM rooms WHERE kind = 'public' ORDER BY id").all() as RoomRow[],
    roomsOf: (userId: number) => q('SELECT id, code, name, kind, capacity, owner_id FROM rooms WHERE owner_id = ? ORDER BY id DESC').all(userId) as RoomRow[],
    addRoom: (code: string, name: string, kind: 'public' | 'private', capacity: number, owner: number | null) => { q('INSERT INTO rooms (code, name, kind, capacity, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(code, name, kind, capacity, owner, Date.now()); return api.room(code)!; },
    dropRoom: (code: string, owner: number) => q("DELETE FROM rooms WHERE code = ? AND owner_id = ? AND kind = 'private'").run(code, owner).changes > 0,

    enter: db.transaction((roomId: number, userId: number) => { const now = Date.now(); q('UPDATE visits SET left_at = ? WHERE user_id = ? AND left_at IS NULL').run(now, userId); q('INSERT INTO visits (room_id, user_id, joined_at) VALUES (?, ?, ?)').run(roomId, userId, now); }),
    exit: (userId: number) => { q('UPDATE visits SET left_at = ? WHERE user_id = ? AND left_at IS NULL').run(Date.now(), userId); },

    meet: (a: number, b: number) => { q('INSERT OR IGNORE INTO acquaintances (low, high, since) VALUES (?, ?, ?)').run(...pair(a, b), Date.now()); },
    know: (a: number, b: number) => !!q('SELECT 1 FROM acquaintances WHERE low = ? AND high = ?').get(...pair(a, b)),

    block: db.transaction((who: number, whom: number) => { q('INSERT OR IGNORE INTO blocks (blocker, blocked, created_at) VALUES (?, ?, ?)').run(who, whom, Date.now()); }),
    unblock: (who: number, whom: number) => { q('DELETE FROM blocks WHERE blocker = ? AND blocked = ?').run(who, whom); },
    hasBlocked: (who: number, whom: number) => !!q('SELECT 1 FROM blocks WHERE blocker = ? AND blocked = ?').get(who, whom),
    /** true if either has blocked the other */
    apart: (a: number, b: number) => !!q('SELECT 1 FROM blocks WHERE (blocker = ? AND blocked = ?) OR (blocker = ? AND blocked = ?)').get(a, b, b, a),
    blockedBy: (who: number) => q('SELECT u.id, u.username, p.display_name AS name FROM blocks b JOIN users u ON u.id = b.blocked JOIN profiles p ON p.user_id = u.id WHERE b.blocker = ? ORDER BY b.created_at DESC').all(who) as { id: number; username: string; name: string }[],
    report: (reporter: number, reported: number, reason: Reason, detail: string, roomId: number | null) => { q('INSERT INTO reports (reporter, reported, reason, detail, room_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(reporter, reported, reason, detail, roomId, Date.now()); },

    say: (roomId: number, sender: number, body: string) => { const at = Date.now(); return { id: Number(q('INSERT INTO messages (room_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(roomId, sender, body, at).lastInsertRowid), at }; },
    /** the last things said in a room, without anyone this reader is apart from */
    recent: (roomId: number, reader: number) => (q('SELECT m.id, m.sender_id AS "from", p.display_name AS name, m.body AS text, m.created_at AS at FROM messages m JOIN profiles p ON p.user_id = m.sender_id WHERE m.room_id = ? AND m.created_at > ? AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker = ? AND b.blocked = m.sender_id) OR (b.blocked = ? AND b.blocker = m.sender_id)) ORDER BY m.id DESC LIMIT 40').all(roomId, Date.now() - ROOM_TALK_HOURS * 3_600_000, reader, reader) as Line[]).reverse(),

    conversation: (a: number, b: number) => (q('SELECT id FROM conversations WHERE low = ? AND high = ?').get(...pair(a, b)) as { id: number } | undefined)?.id ?? null,
    write: db.transaction((from: number, to: number, body: string) => {
      const [low, high] = pair(from, to), at = Date.now();
      q('INSERT OR IGNORE INTO conversations (low, high, created_at) VALUES (?, ?, ?)').run(low, high, at);
      const c = api.conversation(from, to)!, id = Number(q('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(c, from, body, at).lastInsertRowid);
      api.readUpTo(from, to, id);
      return { id, at };
    }),
    /** Only ever looks up a conversation the reader belongs to: the pair is the key. */
    letters: (reader: number, other: number) => { const c = api.conversation(reader, other); return c === null ? [] : (q('SELECT id, sender_id, body, created_at FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 60').all(c) as { id: number; sender_id: number; body: string; created_at: number }[]).reverse(); },
    readUpTo: (reader: number, other: number, id: number) => { const [low, high] = pair(reader, other), col = reader === low ? 'low_read' : 'high_read'; q(`UPDATE conversations SET ${col} = MAX(${col}, ?) WHERE low = ? AND high = ?`).run(id, low, high); },
    threads: (me: number) => q(`
      SELECT o.id, o.username, p.display_name AS name, m.body AS last, m.created_at AS at,
        (SELECT COUNT(*) FROM messages n WHERE n.conversation_id = c.id AND n.sender_id <> @me AND n.id > CASE WHEN c.low = @me THEN c.low_read ELSE c.high_read END) AS unread
      FROM conversations c JOIN users o ON o.id = CASE WHEN c.low = @me THEN c.high ELSE c.low END JOIN profiles p ON p.user_id = o.id
      JOIN messages m ON m.id = (SELECT MAX(id) FROM messages WHERE conversation_id = c.id)
      WHERE (c.low = @me OR c.high = @me) ORDER BY m.id DESC LIMIT 50`).all({ me }) as { id: number; username: string; name: string; last: string; at: number; unread: number }[],
    known: (me: number) => q('SELECT o.id, o.username, p.display_name AS name, a.since FROM acquaintances a JOIN users o ON o.id = CASE WHEN a.low = @me THEN a.high ELSE a.low END JOIN profiles p ON p.user_id = o.id WHERE a.low = @me OR a.high = @me ORDER BY a.since DESC LIMIT 100').all({ me }) as { id: number; username: string; name: string; since: number }[],

    /** Room chat is for the day it was said; sessions end; old visits are nobody's business. */
    tidyUp: () => {
      const now = Date.now();
      q('DELETE FROM messages WHERE room_id IS NOT NULL AND created_at < ?').run(now - ROOM_TALK_HOURS * 3_600_000);
      q('DELETE FROM sessions WHERE expires_at < ?').run(now);
      q('DELETE FROM visits WHERE left_at < ?').run(now - 30 * DAY);
    },
  };
  return api;
}
export type Db = ReturnType<typeof openDb>;
