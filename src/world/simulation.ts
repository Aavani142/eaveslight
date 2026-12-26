import { readLayout } from './assemble';

/** Colliders, seats and steam points, worked out once from the layout. */
export const world = readLayout();
export const seatById = new Map(world.seats.map((s) => [s.id, s]));
