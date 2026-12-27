import type { RootState } from '@react-three/fiber';
import { useCafe } from '../state/useCafe';
import { cafeAudio } from '../audio/engine';
import { player } from './player';
import { view } from './view';
import { useGames } from '../state/useGames';
import { useTable } from '../state/useTable';
import { barista, server } from './service';
import { floor, places, servePoints } from './places';
import { world } from '../world/simulation';
import { ask, useNet } from '../net/useNet';
import { tracks } from '../net/tracks';
import { useCast } from '../character/cast';

/** With `?debug` in the address, tests and the screenshot script can read the live state. */
export function exposeDevTools(three: RootState) {
  if (!new URLSearchParams(location.search).has('debug')) return;
  Object.assign(window, { __cafe: { store: useCafe, player, view, world, audio: cafeAudio, games: useGames, table: useTable, server, barista, places, servePoints, floor, three, net: useNet, ask, tracks, cast: useCast } });
}
