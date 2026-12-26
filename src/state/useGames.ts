import { create } from 'zustand';
import { cafeAudio } from '../audio/engine';
import { houseMove, isDark, legalMoves, play, startBoard, type Board, type Move } from '../games/draughts';
import { cover, deal, done, turn, type Deal } from '../games/pairs';
import { load, save } from './saved';

interface GamesState {
  board: Board;
  turn: 'you' | 'house';
  picked: number | null;
  last: Move | null;
  winner: 'you' | 'house' | null;
  deal: Deal;
  best: number | null;
  /** square or card the keyboard is on; null until a key is used */
  cursor: number | null;
  tapSquare: (s: number) => void;
  tapCard: (i: number) => void;
  moveCursor: (game: 'draughts' | 'pairs', dx: number, dy: number) => void;
  press: (game: 'draughts' | 'pairs') => void;
  restart: (game: 'draughts' | 'pairs') => void;
}
const fresh = () => ({ board: startBoard(), turn: 'you' as const, picked: null, last: null, winner: null });
// a restarted game must ignore replies meant for the old one
let round = 0;

export const useGames = create<GamesState>((set, get) => ({
  ...fresh(),
  deal: deal(),
  best: load<number | null>('pairsBest', null),
  cursor: null,

  tapSquare: (s) => {
    const g = get();
    if (g.turn !== 'you' || g.winner || !isDark(s)) return;
    const moves = legalMoves(g.board, 'you');
    if (moves.some((m) => m.from === s)) { set({ picked: g.picked === s ? null : s }); cafeAudio.tap(0.5); return; }
    const options = moves.filter((m) => m.from === g.picked && m.to === s);
    const mv = options.sort((a, b) => b.takes.length - a.takes.length)[0];
    if (!mv) return;
    const board = play(g.board, mv), mine = ++round;
    cafeAudio.tap(1);
    set({ board, picked: null, last: mv, turn: 'house', winner: legalMoves(board, 'house').length ? null : 'you' });
    if (get().winner) return;
    window.setTimeout(() => {
      if (mine !== round) return;
      const reply = houseMove(get().board);
      if (!reply) return;
      const after = play(get().board, reply);
      cafeAudio.tap(0.8);
      set({ board: after, last: reply, turn: 'you', winner: legalMoves(after, 'you').length ? null : 'house' });
    }, 1000);
  },

  tapCard: (i) => {
    const before = get().deal, next = turn(before, i);
    if (next === before) return;
    cafeAudio.page();
    set({ deal: next });
    if (next.up.length === 2) { const mine = ++round; window.setTimeout(() => { if (mine === round) set({ deal: cover(get().deal) }); }, 1100); }
    if (done(next)) { const best = Math.min(next.turns, get().best ?? Infinity); save('pairsBest', best); set({ best }); }
  },

  moveCursor: (game, dx, dy) => {
    const n = game === 'draughts' ? 8 : 4, c = get().cursor ?? (game === 'draughts' ? 42 : 8);
    set({ cursor: get().cursor === null ? c : ((Math.floor(c / n) + dy + n) % n) * n + (((c % n) + dx + n) % n) });
  },
  press: (game) => { const c = get().cursor; if (c !== null) (game === 'draughts' ? get().tapSquare : get().tapCard)(c); },
  restart: (game) => { round++; set(game === 'draughts' ? { ...fresh(), cursor: null } : { deal: deal(), cursor: null }); },
}));
