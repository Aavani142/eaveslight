/** Who works here. Each file in public/people is one person; `body` picks the matching set of movements. */
export interface PersonInfo { id: string; label: string; body: 'f' | 'm' }

export const staff = {
  server: { id: 'server', label: 'Ava', body: 'f' },
  barista: { id: 'barista', label: 'Josh', body: 'm' },
} satisfies Record<string, PersonInfo>;
export type StaffId = keyof typeof staff;
