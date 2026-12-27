import { world } from '../src/world/simulation';

/** The chairs as the database knows them. After moving furniture, put this in a new migration; a test compares the two. */
export const seatsSql = () => `delete from cafe.places;\ndelete from cafe.seats;\ninsert into cafe.seats (id, x, z, rot) values\n${world.seats.map((s) => `  ('${s.id}', ${+s.x.toFixed(4)}, ${+s.z.toFixed(4)}, ${+s.rot.toFixed(4)})`).join(',\n')};\n`;
