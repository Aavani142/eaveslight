/** What the café serves. The chalkboards, the menu in your hand and the food on the table all read this. */
export interface Dish {
  id: string;
  name: string;
  /** how staff say it back to you */
  said: string;
  note: string;
  kind: 'drink' | 'food';
  /** seconds behind the bar */
  prep: number;
  /** what it looks like on the table */
  look: { vessel: 'cup' | 'glass' | 'mug'; liquid: string; foam?: string } | { plate: 'croissant' | 'tart' | 'bun' | 'loaf' | 'toast' };
  /** how many sips or bites it lasts */
  portions: number;
}

export const menu: Dish[] = [
  { id: 'long', name: 'Long coffee, dark roast', said: 'a long coffee', note: 'Two shots over hot water. Smoky, with a little orange peel.', kind: 'drink', prep: 4, look: { vessel: 'mug', liquid: '#2a140a' }, portions: 6 },
  { id: 'flat', name: 'Flat white', said: 'a flat white', note: 'Short, strong and silky.', kind: 'drink', prep: 5, look: { vessel: 'cup', liquid: '#a8693c', foam: '#e9cfa8' }, portions: 5 },
  { id: 'latte', name: 'Cardamom latte', said: 'a cardamom latte', note: 'Green cardamom crushed to order, in a tall glass.', kind: 'drink', prep: 6, look: { vessel: 'glass', liquid: '#b98556', foam: '#f1dfc0' }, portions: 7 },
  { id: 'tea', name: 'Smoked tea with honey', said: 'a smoked tea', note: 'Black tea dried over pine. The honey is stirred in for you.', kind: 'drink', prep: 5, look: { vessel: 'glass', liquid: '#8a3d12' }, portions: 7 },
  { id: 'milk', name: 'Hot milk and nutmeg', said: 'a hot milk', note: 'No caffeine. Best after dark.', kind: 'drink', prep: 4, look: { vessel: 'mug', liquid: '#efe0c4', foam: '#f7ecd6' }, portions: 6 },
  { id: 'croissant', name: 'Butter croissant', said: 'a croissant', note: 'Warm. It will shed on your jumper.', kind: 'food', prep: 2, look: { plate: 'croissant' }, portions: 5 },
  { id: 'tart', name: 'Cherry tart', said: 'a cherry tart', note: 'Sour cherries, almond pastry.', kind: 'food', prep: 2, look: { plate: 'tart' }, portions: 4 },
  { id: 'bun', name: 'Iced cinnamon bun', said: 'a cinnamon bun', note: 'Unwinds from the outside in.', kind: 'food', prep: 2, look: { plate: 'bun' }, portions: 5 },
  { id: 'loaf', name: 'Treacle loaf', said: 'a slice of treacle loaf', note: 'Dark and sticky, with salted butter.', kind: 'food', prep: 2, look: { plate: 'loaf' }, portions: 4 },
  { id: 'toast', name: 'Toast, any hour', said: 'some toast', note: 'Two slices, butter and plum jam.', kind: 'food', prep: 3, look: { plate: 'toast' }, portions: 5 },
];
export const dishById = new Map(menu.map((d) => [d.id, d]));

/** "a flat white and a cherry tart" */
export const sayOrder = (ids: string[]) => ids.map((i) => dishById.get(i)!.said).join(' and ');
