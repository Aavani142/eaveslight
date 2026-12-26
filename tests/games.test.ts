import { describe, expect, it } from 'vitest';
import { houseMove, legalMoves, other, play, startBoard, type Board, type Side } from '../src/games/draughts';
import { cover, deal, done, turn } from '../src/games/pairs';

const empty = (): Board => Array(64).fill(null);
const put = (b: Board, s: number, side: Side, king = false) => { b[s] = { side, king }; return b; };

describe('draughts', () => {
  it('starts with twelve each and seven opening moves', () => {
    const b = startBoard();
    expect(b.filter((m) => m?.side === 'you')).toHaveLength(12);
    expect(b.filter((m) => m?.side === 'house')).toHaveLength(12);
    expect(legalMoves(b, 'you')).toHaveLength(7);
  });
  it('makes you capture when you can', () => {
    const b = put(put(put(empty(), 42, 'you'), 33, 'house'), 56, 'you');
    const m = legalMoves(b, 'you');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ from: 42, to: 24, takes: [33] });
    expect(play(b, m[0])[33]).toBeNull();
  });
  it('carries on jumping while it can', () => {
    const b = put(put(put(empty(), 56, 'you'), 49, 'house'), 35, 'house');
    expect(legalMoves(b, 'you')[0].takes).toEqual([49, 35]);
  });
  it('crowns at the far row, ends the turn there, and lets kings go back', () => {
    const b = put(put(put(empty(), 17, 'you'), 10, 'house'), 12, 'house');
    const m = legalMoves(b, 'you')[0];
    expect(m.takes).toEqual([10]);
    const after = play(b, m);
    expect(after[3]).toEqual({ side: 'you', king: true });
    expect(legalMoves(put(empty(), 28, 'you', true), 'you')).toHaveLength(4);
  });
  it('always finishes, with only legal moves', () => {
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let g = 0; g < 4; g++) {
      let b = startBoard(), side: Side = 'you', n = 0;
      for (; n < 150; n++) {
        const legal = legalMoves(b, side); if (!legal.length) break;
        const m = side === 'house' ? houseMove(b, rnd)! : legal[Math.floor(rnd() * legal.length)];
        expect(legal).toContainEqual(m);
        const before = b.filter(Boolean).length; b = play(b, m);
        expect(b.filter(Boolean)).toHaveLength(before - m.takes.length);
        side = other(side);
      }
      expect(n).toBeGreaterThan(10);
    }
  });
});

describe('pairs', () => {
  it('deals every picture twice', () => { const c = deal().cards; for (const p of c) expect(c.filter((x) => x === p)).toHaveLength(2); });
  it('keeps matches, covers misses, and knows when it is finished', () => {
    let d = deal();
    const a = 0, match = d.cards.lastIndexOf(d.cards[0]), miss = d.cards.findIndex((p) => p !== d.cards[0]);
    const wrong = turn(turn(d, a), miss);
    expect(wrong.up).toHaveLength(2); expect(turn(wrong, 9)).toBe(wrong); expect(cover(wrong).up).toEqual([]);
    d = turn(turn(d, a), match); expect(d.found[a] && d.found[match]).toBe(true); expect(d.turns).toBe(1);
    d.cards.forEach((p, i) => { if (!d.found[i]) d = turn(turn(d, i), d.cards.lastIndexOf(p)); });
    expect(done(d)).toBe(true);
  });
});
