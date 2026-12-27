/**
 * What someone looks like. The browser draws it, and the database checks its shape and keeps it as JSON.
 * To add a style: put its files in public/people/parts, its colours in partColours.json, and a line here.
 */
export type Body = 'f' | 'm';
export interface Look { body: Body; head: string; fit: string; skin: number; hair: number; top: number; bottom: number; glasses: string; hat: string; neck: string }
export interface Style { id: string; label: string; /** has separate trousers or skirt to colour */ bottom?: boolean }

export const bodies: { id: Body; label: string }[] = [{ id: 'f', label: 'Slighter' }, { id: 'm', label: 'Broader' }];
export const heads: Record<Body, Style[]> = {
  f: [{ id: 'bob', label: 'Loose bob' }, { id: 'sleek', label: 'Sleek bob' }, { id: 'waves', label: 'Long waves' }, { id: 'fringe', label: 'Ponytail, fringe' }, { id: 'bun', label: 'Curly bun' }, { id: 'pinned', label: 'Pinned up' }],
  m: [{ id: 'curls', label: 'Curls' }, { id: 'afro', label: 'Afro and beard' }, { id: 'swept', label: 'Swept back' }, { id: 'crop', label: 'Short crop' }, { id: 'coils', label: 'Close coils' }, { id: 'tousled', label: 'Tousled' }],
};
export const fits: Record<Body, Style[]> = {
  f: [{ id: 'cardigan', label: 'Wool cardigan', bottom: true }, { id: 'dress', label: 'Knitted dress' }, { id: 'jacket', label: 'Tweed jacket', bottom: true }, { id: 'blouse', label: 'Blouse and skirt', bottom: true }, { id: 'tee', label: 'T-shirt, jeans', bottom: true }, { id: 'hoodie', label: 'Hoodie, shorts', bottom: true }],
  m: [{ id: 'jumper', label: 'Knitted jumper', bottom: true }, { id: 'parka', label: 'Hooded jacket', bottom: true }, { id: 'blazer', label: 'Blazer', bottom: true }, { id: 'shirt', label: 'Cotton shirt', bottom: true }, { id: 'denim', label: 'Denim jacket', bottom: true }, { id: 'tee', label: 'T-shirt, jeans', bottom: true }],
};
export interface Shade { label: string; hex: string }
export const skins: Shade[] = [
  { label: 'Porcelain', hex: '#edc4ab' }, { label: 'Fair', hex: '#dfae8f' }, { label: 'Honey', hex: '#cb9c7a' }, { label: 'Olive', hex: '#b58a68' },
  { label: 'Tan', hex: '#a07759' }, { label: 'Umber', hex: '#87634b' }, { label: 'Cocoa', hex: '#6d5040' }, { label: 'Ebony', hex: '#574035' },
];
export const hairs: Shade[] = [
  { label: 'Black', hex: '#17120f' }, { label: 'Dark brown', hex: '#35221a' }, { label: 'Chestnut', hex: '#5b3420' }, { label: 'Light brown', hex: '#86603d' }, { label: 'Blond', hex: '#c9a267' },
  { label: 'Copper', hex: '#834a30' }, { label: 'Silver', hex: '#a9a6a1' }, { label: 'Plum', hex: '#5a2743' }, { label: 'Teal', hex: '#1f5a5c' },
];
/** 0 keeps the cloth as it was made. */
export const cloths: Shade[] = [
  { label: 'As made', hex: '' }, { label: 'Oat', hex: '#cdbb98' }, { label: 'Cream', hex: '#e6dcc6' }, { label: 'Charcoal', hex: '#34332f' }, { label: 'Oxblood', hex: '#742f39' }, { label: 'Terracotta', hex: '#a85236' },
  { label: 'Mustard', hex: '#b98a2e' }, { label: 'Moss', hex: '#5d6b38' }, { label: 'Bottle', hex: '#28493a' }, { label: 'Slate blue', hex: '#4a6480' }, { label: 'Navy', hex: '#232f4a' }, { label: 'Heather', hex: '#7d6688' },
];
export const glasses: Style[] = [{ id: '', label: 'None' }, { id: 'round', label: 'Round' }, { id: 'square', label: 'Square' }];
export const hats: Style[] = [{ id: '', label: 'None' }, { id: 'beanie', label: 'Beanie' }, { id: 'beret', label: 'Beret' }, { id: 'headphones', label: 'Headphones' }];
export const necks: Style[] = [{ id: '', label: 'None' }, { id: 'scarf', label: 'Scarf' }];

const has = (list: Style[], id: unknown) => list.some((s) => s.id === id);
const within = (list: unknown[], n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < list.length;
/** Is this exactly a look we can draw? Used before anyone else's look is drawn; the database checks its shape. */
export function isLook(v: unknown): v is Look {
  if (!v || typeof v !== 'object') return false;
  const l = v as Look;
  return (l.body === 'f' || l.body === 'm') && has(heads[l.body], l.head) && has(fits[l.body], l.fit) && within(skins, l.skin) && within(hairs, l.hair)
    && within(cloths, l.top) && within(cloths, l.bottom) && has(glasses, l.glasses) && has(hats, l.hat) && has(necks, l.neck) && Object.keys(l).length === 10;
}
export function randomLook(rnd = Math.random): Look {
  const pick = <T,>(l: T[]) => Math.floor(rnd() * l.length), body: Body = rnd() < 0.5 ? 'f' : 'm';
  return { body, head: heads[body][pick(heads[body])].id, fit: fits[body][pick(fits[body])].id, skin: pick(skins), hair: Math.min(pick(hairs), 6), top: pick(cloths), bottom: pick(cloths.slice(0, 5)), glasses: rnd() < 0.25 ? 'round' : '', hat: rnd() < 0.15 ? 'beanie' : '', neck: rnd() < 0.2 ? 'scarf' : '' };
}
/** The same person in the other build: styles are matched by their place in the list. */
export function changeBody(l: Look, body: Body): Look {
  if (l.body === body) return l;
  const swap = (from: Style[], to: Style[], id: string) => to[Math.max(0, from.findIndex((s) => s.id === id)) % to.length].id;
  return { ...l, body, head: swap(heads[l.body], heads[body], l.head), fit: swap(fits[l.body], fits[body], l.fit) };
}
