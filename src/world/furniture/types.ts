import type { Batch } from '../build/Batch';

export type SeatKind = 'chair' | 'stool' | 'bench' | 'armchair';

/** Shapes used for walking and camera collisions, in the piece's local space. */
export type LocalCollider =
  | { type: 'box'; x: number; z: number; w: number; d: number; h: number; /** swings open for staff */ gate?: boolean }
  | { type: 'circle'; x: number; z: number; r: number; h: number };

export interface LocalSeat { x: number; z: number; /** height of the cushion */ h: number; face?: number; kind: SeatKind }

export interface Piece {
  build: (b: Batch) => void;
  colliders?: LocalCollider[];
  seats?: LocalSeat[];
  /** local points that give off steam */
  steam?: [number, number, number][];
}
