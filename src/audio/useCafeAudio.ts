import { useEffect } from 'react';
import { useCafe } from '../state/useCafe';
import { cafeAudio } from './engine';

/** Keeps the sound in step with what is happening in the room. */
export function useCafeAudio() {
  const { soundOn, phase, raining, musicOn, volume, bellAt, logAt, catAt, seatId } = useCafe();
  useEffect(() => { cafeAudio.configure({ on: soundOn, inside: phase === 'inside', raining, music: musicOn, volume }); }, [soundOn, phase, raining, musicOn, volume]);
  useEffect(() => { if (bellAt > 0) cafeAudio.bell(); }, [bellAt]);
  useEffect(() => { if (logAt > 0) cafeAudio.log(); }, [logAt]);
  useEffect(() => { if (catAt > 0) cafeAudio.purr(); }, [catAt]);
  useEffect(() => { if (seatId) cafeAudio.chair(); }, [seatId]);
  useEffect(() => {
    // stay quiet in a background tab
    const f = () => { const s = useCafe.getState(); cafeAudio.configure({ on: s.soundOn && !document.hidden, inside: s.phase === 'inside', raining: s.raining, music: s.musicOn, volume: s.volume }); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
}
