import { create } from 'zustand';
import type { TimeOfDay } from '../config/timeOfDay';
import { interactionById } from '../systems/interactions';
import { seatById, world } from '../world/simulation';
import { player, placeInside, placeOutside, PLAYER_RADIUS } from '../systems/player';
import { findStandPoint } from '../systems/seating';
import { clearInput } from '../systems/input';
import { isLook, randomLook, type Look } from '../config/avatar';
import type { StaffId } from '../config/people';
import { link } from '../net/link';
import { load, save } from './saved';

export type Phase = 'loading' | 'outside' | 'entering' | 'inside' | 'leaving';
export type Panel = 'reception' | 'books' | 'sound' | 'help' | 'menu' | 'notes' | 'games' | 'talk' | 'account' | 'look' | 'you' | 'rooms' | null;
/** What the visitor is doing at their table. */
export type Activity = 'draughts' | 'pairs' | null;
/** How far along an order is. */
export type Service = 'free' | 'coming' | 'asking' | 'making' | 'bringing';
export type Channel = 'master' | 'room' | 'rain' | 'music';

interface CafeState {
  phase: Phase;
  time: TimeOfDay;
  raining: boolean;
  panel: Panel;
  /** id of the interaction in reach, if any */
  near: string | null;
  seatId: string | null;
  gazing: boolean;
  activity: Activity;
  /** true looks through the visitor's eyes, false follows from behind */
  firstPerson: boolean;
  look: Look;
  service: Service;
  /** who is looking after the current order */
  waiter: StaffId;
  /** which member of staff is near enough to talk to, and who you are talking to */
  close: StaffId | null;
  talkingTo: StaffId | null;
  /** the last thing a member of staff said */
  said: { who: string; text: string; at: number } | null;
  soundOn: boolean;
  volume: Record<Channel, number>;
  musicOn: boolean;
  /** performance.now() of the last bell, log and cat interactions; animations read these */
  bellAt: number;
  logAt: number;
  catAt: number;
  touch: boolean;
  accountTab: 'new' | 'login';

  setPhase: (p: Phase) => void;
  enter: () => void;
  leave: () => void;
  setNear: (id: string | null) => void;
  interact: () => void;
  standUp: () => void;
  toggleGaze: () => void;
  toggleView: () => void;
  setLook: (l: Look) => void;
  setActivity: (a: Activity) => void;
  say: (who: string, text: string) => void;
  openPanel: (p: Panel) => void;
  talk: () => void;
  setTime: (t: TimeOfDay) => void;
  setRaining: (r: boolean) => void;
  setSound: (on: boolean) => void;
  setVolume: (c: Channel, v: number) => void;
}

const LONG_AGO = -1e9;
/** waiting to hear whether a chair is free */
let sitting = false;

export const useCafe = create<CafeState>((set, get) => ({
  phase: 'loading',
  time: 'dusk',
  raining: true,
  panel: null,
  near: null,
  seatId: null,
  gazing: false,
  activity: null,
  firstPerson: load('firstPerson', true),
  look: (() => { const l = load<unknown>('look', null); return isLook(l) ? l : randomLook(); })(),
  service: 'free',
  waiter: 'server',
  close: null,
  talkingTo: null,
  said: null,
  soundOn: false,
  volume: { master: 0.8, room: 0.6, rain: 0.6, music: 0.5 },
  musicOn: false,
  bellAt: LONG_AGO,
  logAt: LONG_AGO,
  catAt: LONG_AGO,
  touch: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  accountTab: 'new',

  setPhase: (phase) => {
    if (phase === 'inside') placeInside(link.at);
    if (phase === 'outside') placeOutside();
    set({ phase });
  },
  enter: () => {
    if (get().phase !== 'outside') return;
    // the walk through the door is a long camera move, so skip it for anyone who asked for less motion
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) get().setPhase('inside');
    else set({ phase: 'entering' });
  },
  leave: () => {
    if (get().phase !== 'inside') return;
    clearInput(); link.leave?.();
    set({ phase: 'leaving', panel: null, talkingTo: null, close: null, near: null, seatId: null, gazing: false, activity: null, said: null });
  },
  setNear: (near) => { if (near !== get().near) set({ near }); },

  interact: () => {
    const s = get();
    if (s.phase !== 'inside' || s.panel || s.activity) return;
    if (s.seatId) { s.standUp(); return; }
    const it = s.near ? interactionById.get(s.near) : null;
    if (!it) return;
    const now = performance.now();
    switch (it.kind) {
      case 'seat': {
        const seat = seatById.get(it.id)!;
        const sit = (stand: { x: number; z: number } | null) => {
          if (!stand || get().phase !== 'inside' || player.mode !== 'walking') return;
          player.seat = seat; player.stand = stand; player.mode = 'sitting-down';
          set({ seatId: seat.id, near: null });
        };
        // in company, the server decides who gets the chair
        if (!link.sit) sit(findStandPoint(seat, PLAYER_RADIUS, world.colliders, player));
        else if (!sitting) { sitting = true; void link.sit(seat.id).then(sit).finally(() => { sitting = false; }); }
        break;
      }
      case 'reception': clearInput(); set({ panel: 'reception', bellAt: now }); break;
      case 'books': clearInput(); set({ panel: 'books' }); break;
      case 'stove': set({ logAt: now }); break;
      case 'cat': set({ catAt: now }); break;
      case 'record': set({ musicOn: !s.musicOn }); link.mood?.({ music: !s.musicOn }); break;
      case 'door': s.leave(); break;
    }
  },
  standUp: () => {
    if (!get().seatId || player.mode !== 'seated') return;
    player.mode = 'standing-up'; link.rise?.();
    set({ seatId: null, gazing: false, activity: null });
  },
  toggleGaze: () => {
    const s = get();
    if (s.seatId && seatById.get(s.seatId)?.zone === 'window') set({ gazing: !s.gazing });
  },
  toggleView: () => { const firstPerson = !get().firstPerson; save('firstPerson', firstPerson); set({ firstPerson }); },
  setLook: (look) => { save('look', look); set({ look }); },
  setActivity: (activity) => { if (activity && !get().seatId) return; clearInput(); set({ activity, panel: null, gazing: false }); },
  say: (who, text) => set({ said: { who, text, at: performance.now() } }),
  openPanel: (panel) => { if (panel) clearInput(); set({ panel, talkingTo: null }); },
  talk: () => { const s = get(); if (!s.close || s.phase !== 'inside' || s.activity || s.gazing) return; clearInput(); set({ panel: 'talk', talkingTo: s.close, said: null }); },
  setTime: (time) => { set({ time }); link.mood?.({ time }); },
  setRaining: (raining) => { set({ raining }); link.mood?.({ raining }); },
  setSound: (soundOn) => set({ soundOn }),
  setVolume: (c, v) => set({ volume: { ...get().volume, [c]: v } }),
}));
