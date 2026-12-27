import { create } from 'zustand';
import type { Person } from './Person';

/** You and the staff. Filled before the doors open. Other visitors are looked after by Others.tsx. */
export const useCast = create<{ visitor: Person | null; server: Person | null; barista: Person | null }>(() => ({ visitor: null, server: null, barista: null }));
