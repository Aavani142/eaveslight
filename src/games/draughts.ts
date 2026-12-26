/**
 * English draughts. Squares are 0-63, row 0 at the far side of the table.
 * You play light from the near side and move first; captures are compulsory.
 */
export type Side = 'you' | 'house';
export interface Man { side: Side; king: boolean }
export type Board = (Man | null)[];
export interface Move { from: number; to: number; /** squares jumped, in order */ takes: number[]; /** every square landed on */ path: number[] }

const row = (s: number) => s >> 3, col = (s: number) => s & 7;
export const isDark = (s: number) => (row(s) + col(s)) % 2 === 1;
export const other = (s: Side): Side => (s === 'you' ? 'house' : 'you');

export function startBoard(): Board {
  return Array.from({ length: 64 }, (_, s) => (!isDark(s) ? null : row(s) < 3 ? { side: 'house', king: false } : row(s) > 4 ? { side: 'you', king: false } : null));
}

const steps = (m: Man) => (m.king ? [-1, 1] : m.side === 'you' ? [-1] : [1]);

function jumps(b: Board, at: number, m: Man, origin: number, takes: number[], path: number[], out: Move[]) {
  let more = false;
  for (const dr of steps(m)) for (const dc of [-1, 1]) {
    const r = row(at) + dr * 2, c = col(at) + dc * 2;
    if (r < 0 || r > 7 || c < 0 || c > 7) continue;
    const over = at + dr * 8 + dc, to = r * 8 + c, prey = b[over];
    if (!prey || prey.side === m.side || takes.includes(over) || (b[to] && to !== origin)) continue;
    more = true;
    // reaching the far row ends the turn, even if another jump would be open to a king
    const crowned = !m.king && (r === 0 || r === 7);
    const t = [...takes, over], p = [...path, to];
    if (crowned) out.push({ from: origin, to, takes: t, path: p });
    else jumps(b, to, m, origin, t, p, out);
  }
  if (!more && takes.length) out.push({ from: origin, to: at, takes, path });
}

export function legalMoves(b: Board, side: Side): Move[] {
  const caps: Move[] = [], quiet: Move[] = [];
  b.forEach((m, s) => {
    if (!m || m.side !== side) return;
    jumps(b, s, m, s, [], [], caps);
    for (const dr of steps(m)) for (const dc of [-1, 1]) {
      const r = row(s) + dr, c = col(s) + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8 && !b[r * 8 + c]) quiet.push({ from: s, to: r * 8 + c, takes: [], path: [r * 8 + c] });
    }
  });
  return caps.length ? caps : quiet;
}

export function play(b: Board, mv: Move): Board {
  const n = b.slice(), m = n[mv.from]!;
  n[mv.from] = null;
  for (const t of mv.takes) n[t] = null;
  n[mv.to] = { side: m.side, king: m.king || row(mv.to) === (m.side === 'you' ? 0 : 7) };
  return n;
}

function worth(b: Board) {
  let v = 0;
  b.forEach((m, s) => {
    if (!m) return;
    const ahead = m.side === 'you' ? 7 - row(s) : row(s), centre = 3.5 - Math.abs(col(s) - 3.5);
    v += (m.side === 'house' ? 1 : -1) * (m.king ? 175 : 100 + ahead * 3 + centre);
  });
  return v;
}

function search(b: Board, side: Side, depth: number, alpha: number, beta: number): number {
  const moves = legalMoves(b, side);
  if (!moves.length) return side === 'house' ? -9000 - depth : 9000 + depth;
  if (depth <= 0 && !moves[0].takes.length) return worth(b);
  for (const m of moves) {
    const v = search(play(b, m), other(side), depth - 1, alpha, beta);
    if (side === 'house') alpha = Math.max(alpha, v); else beta = Math.min(beta, v);
    if (alpha >= beta) break;
  }
  return side === 'house' ? alpha : beta;
}

/** The house's reply: looks a few moves ahead, and is a little absent-minded so it can be beaten. */
export function houseMove(b: Board, rnd: () => number = Math.random): Move | null {
  let best: Move | null = null, top = -Infinity;
  for (const m of legalMoves(b, 'house')) {
    const v = search(play(b, m), 'you', 3, -Infinity, Infinity) + rnd() * 14;
    if (v > top) { top = v; best = m; }
  }
  return best;
}
