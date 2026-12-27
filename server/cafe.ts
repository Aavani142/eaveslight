import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { hashToken, tokenFrom } from './accounts';
import { openApi, sameOrigin, type ApiOptions } from './api';
import { openDb } from './db';
import { openRooms, type Io } from './rooms';

export interface CafeOptions extends ApiOptions { file?: string; grace?: number }

/** The whole back of the café, attached to any HTTP server: the production one, Vite's, or a test's. */
export function openCafe(http: HttpServer, { file = 'data/eaveslight.db', grace, ...api }: CafeOptions = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = openDb(file);
  const io: Io = new Server(http, {
    serveClient: false, maxHttpBufferSize: 8192, pingInterval: 10_000, pingTimeout: 8000, destroyUpgrade: false,
    allowRequest: (req, done) => done(null, sameOrigin(req)),
  });
  io.use((sock, next) => {
    const token = tokenFrom(sock.handshake.headers.cookie), session = token ? hashToken(token) : '', user = session ? db.sessionUser(session) : null;
    if (!user) { next(new Error('signed-out')); return; }
    sock.data = { user, session }; next();
  });
  const rooms = openRooms(io, db, { grace }), web = openApi(db, rooms, api);
  db.tidyUp(); const broom = setInterval(db.tidyUp, 600_000); broom.unref();
  return {
    db, rooms, api: web.handle,
    close: async () => { clearInterval(broom); rooms.close(); web.close(); io.disconnectSockets(true); await io.close(); db.close(); },
  };
}
