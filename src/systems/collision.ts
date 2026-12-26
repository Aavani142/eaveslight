/**
 * Walking happens on a floor plan, so collisions are solved in 2D: the visitor is a circle,
 * furniture is circles and rotated boxes. Heights are kept for the camera, which can see
 * over a table but not through a bookcase.
 */
export type Collider =
  | { type: 'circle'; x: number; z: number; r: number; h: number }
  | { type: 'box'; x: number; z: number; hw: number; hd: number; rot: number; h: number; gate?: boolean };

export interface Point { x: number; z: number }

/** Push the circle out of one collider, writing into `p`. Returns true if it was touching. */
export function pushOut(p: Point, radius: number, c: Collider): boolean {
  const dx = p.x - c.x, dz = p.z - c.z;
  if (c.type === 'circle') {
    const min = radius + c.r, d2 = dx * dx + dz * dz;
    if (d2 >= min * min) return false;
    const d = Math.sqrt(d2) || 1e-4;
    p.x = c.x + (d2 ? dx / d : 1) * min;
    p.z = c.z + (d2 ? dz / d : 0) * min;
    return true;
  }
  const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
  let ox = lx - qx, oz = lz - qz;
  const d2 = ox * ox + oz * oz;
  if (d2 >= radius * radius) return false;
  let nx: number, nz: number;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    nx = qx + (ox / d) * radius; nz = qz + (oz / d) * radius;
  } else { // centre is inside: leave by the nearest face
    ox = c.hw - Math.abs(lx); oz = c.hd - Math.abs(lz);
    nx = lx; nz = lz;
    if (ox < oz) nx = (lx < 0 ? -1 : 1) * (c.hw + radius);
    else nz = (lz < 0 ? -1 : 1) * (c.hd + radius);
  }
  p.x = c.x + nx * cos + nz * sin;
  p.z = c.z - nx * sin + nz * cos;
  return true;
}

export function overlaps(x: number, z: number, radius: number, colliders: Collider[]) {
  const p = { x, z };
  return colliders.some((c) => { p.x = x; p.z = z; return pushOut(p, radius, c); });
}

/** Move with sliding. Long moves are split so nothing thin can be skipped over. */
export function moveCircle(from: Point, dx: number, dz: number, radius: number, colliders: Collider[]): Point {
  const p = { x: from.x, z: from.z };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.4)));
  for (let s = 0; s < steps; s++) {
    const bx = p.x, bz = p.z;
    p.x += dx / steps; p.z += dz / steps;
    let clean = false;
    for (let i = 0; i < 6 && !clean; i++) {
      clean = true;
      for (const c of colliders) if (pushOut(p, radius, c)) clean = false;
    }
    if (!clean && overlaps(p.x, p.z, radius - 0.01, colliders)) { p.x = bx; p.z = bz; break; } // wedged: stay put
  }
  return p;
}

/** Is a point in space inside something solid? Used to keep the camera out of walls and tall furniture. */
export function solidAt(x: number, y: number, z: number, pad: number, colliders: Collider[]) {
  const p = { x, z };
  for (const c of colliders) {
    if (y > c.h + pad) continue;
    p.x = x; p.z = z;
    if (pushOut(p, pad, c)) return true;
  }
  return false;
}
