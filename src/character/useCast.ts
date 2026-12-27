import { staff } from '../config/people';
import type { Look } from '../config/avatar';
import { useCafe } from '../state/useCafe';
import { useCast } from './cast';
import { loadLook, loadPerson, sameParts } from './Person';

export async function gatherCast() {
  const look = useCafe.getState().look;
  const [visitor, server, barista] = await Promise.all([loadLook(look), loadPerson(staff.server), loadPerson(staff.barista)]);
  useCast.setState({ visitor, server, barista }); worn = look;
}

let worn: Look | null = null;
/** Colours change at once; a new head or outfit is swapped in when it has arrived. */
function change(look: Look) {
  const { visitor } = useCast.getState();
  if (!visitor || !worn || look === worn) return;
  if (sameParts(look, worn)) { visitor.dress!(look); worn = look; return; }
  loadLook(look).then((p) => {
    const now = useCafe.getState().look;
    if (!sameParts(now, look)) { p.dispose(); return; }
    useCast.getState().visitor?.dispose(); p.dress!(now); worn = now; useCast.setState({ visitor: p });
  }, (e) => console.error('Those clothes could not be loaded', e));
}
// nothing may be swapped while the shaders are still being prepared, so a look that arrives early waits for the doors to open
useCafe.subscribe((s, before) => { if (s.phase !== 'loading' && (s.look !== before.look || before.phase === 'loading')) change(s.look); });
