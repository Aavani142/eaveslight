/** Find the matching cards. Sixteen cards, eight pictures from around the café. */
export const pictures = ['cup', 'cat', 'umbrella', 'moon', 'pear', 'key', 'leaf', 'lamp'] as const;
export type Picture = (typeof pictures)[number];
export interface Deal { cards: Picture[]; found: boolean[]; up: number[]; turns: number }

export function deal(rnd: () => number = Math.random): Deal {
  const cards = [...pictures, ...pictures] as Picture[];
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return { cards, found: cards.map(() => false), up: [], turns: 0 };
}

/** Turn a card. With two unmatched cards showing, call `cover` first. */
export function turn(d: Deal, i: number): Deal {
  if (d.up.length >= 2 || d.found[i] || d.up.includes(i)) return d;
  const up = [...d.up, i];
  if (up.length < 2) return { ...d, up };
  const match = d.cards[up[0]] === d.cards[up[1]];
  return { ...d, turns: d.turns + 1, up: match ? [] : up, found: match ? d.found.map((f, k) => f || up.includes(k)) : d.found };
}
export const cover = (d: Deal): Deal => ({ ...d, up: [] });
export const done = (d: Deal) => d.found.every(Boolean);
