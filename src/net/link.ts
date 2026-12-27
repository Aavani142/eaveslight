import type { Point } from '../systems/collision';
import type { Mood } from './protocol';

/**
 * Where the café meets the network. The room asks `link` before anything others could disagree about.
 * With nobody connected every entry is null and the café works on its own, as it did before.
 */
export const link: {
  sit: ((seat: string) => Promise<Point | null>) | null;
  rise: (() => void) | null;
  leave: (() => void) | null;
  mood: ((m: Partial<Mood>) => void) | null;
  /** where the server has put you, used once when you come in */
  at: { x: number; z: number; h: number } | null;
} = { sit: null, rise: null, leave: null, mood: null, at: null };

/** Chairs with somebody else in them. */
export const occupied = new Set<string>();
