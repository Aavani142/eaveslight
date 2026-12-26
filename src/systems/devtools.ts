import type { RootState } from '@react-three/fiber';
import { useCafe } from '../state/useCafe';
import { cafeAudio } from '../audio/engine';
import { player } from './player';
import { view } from './view';
import { world } from '../world/simulation';

/** With `?debug` in the address, tests and the screenshot script can read the live state. */
export function exposeDevTools(three: RootState) {
  if (!new URLSearchParams(location.search).has('debug')) return;
  Object.assign(window, { __cafe: { store: useCafe, player, view, world, audio: cafeAudio, three } });
}
