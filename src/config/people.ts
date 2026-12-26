/** Who can visit, and who works here. Each file in public/people is one person; `body` picks the matching set of movements. */
export interface PersonInfo { id: string; label: string; body: 'f' | 'm' }

export const visitors: PersonInfo[] = [
  { id: 'cardigan', label: 'Wool cardigan', body: 'f' },
  { id: 'jacket', label: 'Black jacket', body: 'm' },
  { id: 'dress', label: 'Knitted dress', body: 'f' },
  { id: 'jumper', label: 'Cream jumper', body: 'm' },
];
export const staff = {
  server: { id: 'server', label: 'Ava', body: 'f' },
  barista: { id: 'barista', label: 'Josh', body: 'm' },
} satisfies Record<string, PersonInfo>;
export type StaffId = keyof typeof staff;
export const visitorById = (id: string) => visitors.find((v) => v.id === id) ?? visitors[0];
