import { create } from 'zustand';
import { dishById } from '../config/menu';

/** Something served: waiting on the bar, on its way, or on a table. */
export interface Served { key: number; dish: string; left: number; seatId: string; where: 'bar' | 'tray' | 'table' }

interface TableState {
  items: Served[];
  /** the sip or bite happening now */
  tasting: { key: number; at: number } | null;
  add: (seatId: string, dishes: string[]) => void;
  move: (from: Served['where'], to: Served['where']) => void;
  taste: (key: number) => void;
  clearEmpties: (seatId: string) => void;
  reset: () => void;
}
let next = 1;
export const TASTE_SECONDS = 2.1;

export const useTable = create<TableState>((set, get) => ({
  items: [],
  tasting: null,
  add: (seatId, dishes) => set({ items: [...get().items, ...dishes.map((dish): Served => ({ key: next++, dish, left: dishById.get(dish)!.portions, seatId, where: 'bar' }))] }),
  move: (from, to) => {
    const moving = get().items.filter((i) => i.where === from);
    // a new drink takes the place of the old one
    const kept = to !== 'table' ? get().items : get().items.filter((i) => i.where !== 'table' || !moving.some((m) => m.seatId === i.seatId && dishById.get(m.dish)!.kind === dishById.get(i.dish)!.kind));
    set({ items: kept.map((i) => (i.where === from ? { ...i, where: to } : i)) });
  },
  taste: (key) => {
    const t = get(), item = t.items.find((i) => i.key === key);
    if (!item || item.left <= 0 || (t.tasting && performance.now() - t.tasting.at < TASTE_SECONDS * 1000)) return;
    set({ tasting: { key, at: performance.now() } });
    // it goes down at the moment it reaches you
    window.setTimeout(() => set({ items: get().items.map((i) => (i.key === key ? { ...i, left: i.left - 1 } : i)) }), TASTE_SECONDS * 500);
  },
  clearEmpties: (seatId) => set({ items: get().items.filter((i) => i.seatId !== seatId || i.where !== 'table' || i.left > 0) }),
  reset: () => set({ items: [], tasting: null }),
}));
export const atSeat = (items: Served[], seatId: string | null) => items.filter((i) => i.seatId === seatId && i.where === 'table');
