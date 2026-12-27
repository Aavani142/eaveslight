import { overlaps } from '../systems/collision';
import { PLAYER_RADIUS } from '../systems/player';
import { room } from '../world/plan';
import { world } from '../world/simulation';

/** Could a person be here? Walls and furniture are as solid for others as they are for you. */
export const standable = (x: number, z: number) => x >= room.x0 && x <= room.x1 && z >= room.z0 && z <= room.z1 && !overlaps(x, z, PLAYER_RADIUS - 0.04, world.colliders);
