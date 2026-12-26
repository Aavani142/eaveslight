import { create } from 'zustand';
import { staff, visitorById } from '../config/people';
import { useCafe } from '../state/useCafe';
import { loadPerson, type Person } from './Person';

/** Everyone currently loaded. Filled before the doors open. */
export const useCast = create<{ visitor: Person | null; server: Person | null; barista: Person | null }>(() => ({ visitor: null, server: null, barista: null }));

export async function gatherCast() {
  const [visitor, server, barista] = await Promise.all([loadPerson(visitorById(useCafe.getState().visitorId)), loadPerson(staff.server), loadPerson(staff.barista)]);
  useCast.setState({ visitor, server, barista });
}

// swap the visitor when a different one is chosen; the old one stays until the new one is ready
useCafe.subscribe((s, before) => {
  if (s.visitorId === before.visitorId || !useCast.getState().visitor) return;
  loadPerson(visitorById(s.visitorId)).then((p) => {
    if (useCafe.getState().visitorId !== s.visitorId) return;
    useCast.getState().visitor?.dispose();
    useCast.setState({ visitor: p });
  }, (e) => console.error('That visitor could not be loaded', e));
});
