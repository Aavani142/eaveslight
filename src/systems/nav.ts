import { overlaps, type Collider, type Point } from './collision';
import { room } from '../world/plan';

const STEP = 0.125;

/** A walkable grid for staff, built once from the same colliders the visitor bumps into. */
export class FloorPlan {
  private w = Math.round((room.x1 - room.x0) / STEP) + 1;
  private h = Math.round((room.z1 - room.z0) / STEP) + 1;
  private open: Uint8Array;

  constructor(private colliders: Collider[], private radius = 0.24) {
    this.open = new Uint8Array(this.w * this.h);
    for (let i = 0; i < this.open.length; i++) { const p = this.at(i); this.open[i] = overlaps(p.x, p.z, radius, colliders) ? 0 : 1; }
  }

  private at(i: number): Point { return { x: room.x0 + (i % this.w) * STEP, z: room.z0 + Math.floor(i / this.w) * STEP }; }

  cells(test: (p: Point) => boolean) { const out: Point[] = []; for (let i = 0; i < this.open.length; i++) if (this.open[i]) { const p = this.at(i); if (test(p)) out.push(p); } return out; }

  private nearest(p: Point) {
    let best = -1, d = Infinity;
    for (let i = 0; i < this.open.length; i++) if (this.open[i]) { const q = this.at(i), e = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (e < d) { d = e; best = i; } }
    return best;
  }

  private clear(a: Point, b: Point) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.06);
    for (let i = 1; i < n; i++) if (overlaps(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, this.radius - 0.02, this.colliders)) return false;
    return true;
  }

  /** Shortest way round the furniture, straightened out. Null if there is none. */
  route(from: Point, to: Point): Point[] | null {
    const start = this.nearest(from), goal = this.nearest(to), n = this.open.length;
    const cost = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), shut = new Uint8Array(n);
    const g = this.at(goal), guess = (i: number) => { const p = this.at(i); return Math.hypot(p.x - g.x, p.z - g.z); };
    // buckets keep this fast enough to run between frames
    const buckets: number[][] = []; const push = (i: number, f: number) => { (buckets[Math.floor(f / 0.06)] ??= []).push(i); };
    cost[start] = 0; push(start, guess(start));
    for (let k = 0; k < buckets.length; k++) while (buckets[k]?.length) {
      const i = buckets[k].pop()!;
      if (shut[i]) continue;
      shut[i] = 1;
      if (i === goal) { k = buckets.length; break; }
      const cx = i % this.w, cz = Math.floor(i / this.w);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz, j = z * this.w + x;
        if ((!dx && !dz) || x < 0 || z < 0 || x >= this.w || z >= this.h || !this.open[j] || shut[j]) continue;
        if (dx && dz && (!this.open[cz * this.w + x] || !this.open[z * this.w + cx])) continue;
        const c = cost[i] + STEP * (dx && dz ? Math.SQRT2 : 1);
        if (c < cost[j] - 1e-6) { cost[j] = c; prev[j] = i; push(j, Math.max(c + guess(j), k * 0.06)); }
      }
    }
    if (goal !== start && prev[goal] < 0) return null;
    const raw: Point[] = []; for (let i = goal; i >= 0; i = prev[i]) raw.unshift(this.at(i));
    const out: Point[] = []; let a: Point = from, i = 0;
    while (i < raw.length) { let j = raw.length - 1; while (j > i && !this.clear(a, raw[j])) j--; out.push(raw[j]); a = raw[j]; i = j + 1; }
    return out;
  }
}
