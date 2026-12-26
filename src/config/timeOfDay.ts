export type TimeOfDay = 'morning' | 'dusk' | 'night';

/** One lighting recipe. All numeric and colour fields are blended when the time changes. */
export interface Atmosphere {
  label: string;
  note: string;
  skyTop: string;
  skyLow: string;
  fog: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** multiplier for every lamp, bulb and lantern */
  lamps: number;
  /** brightness of windows in the town across the water */
  townWindows: number;
  /** light passing through the coloured fanlights */
  fanlight: number;
  exposure: number;
}

export const atmospheres: Record<TimeOfDay, Atmosphere> = {
  morning: {
    label: 'Grey morning',
    note: 'Soft light off the water. The lamps are turned low.',
    skyTop: '#8fa3ad', skyLow: '#e0d8c6', fog: '#c3c4ba', fogDensity: 0.016,
    sunColor: '#ffe2b8', sunIntensity: 3.4,
    hemiSky: '#c9d6da', hemiGround: '#a58a68', hemiIntensity: 2.1,
    lamps: 0.55, townWindows: 0.25, fanlight: 1, exposure: 1.75,
  },
  dusk: {
    label: 'Blue hour',
    note: 'The town goes blue and every lamp comes on.',
    skyTop: '#28405a', skyLow: '#b98d74', fog: '#56687a', fogDensity: 0.02,
    sunColor: '#a9c0e0', sunIntensity: 0.9,
    hemiSky: '#8ea6c0', hemiGround: '#8a5c38', hemiIntensity: 0.5,
    lamps: 1, townWindows: 1.5, fanlight: 0.62, exposure: 1.5,
  },
  night: {
    label: 'Late',
    note: 'Only the lamps, the stove and the rain.',
    skyTop: '#0b1420', skyLow: '#26303f', fog: '#1a2430', fogDensity: 0.026,
    sunColor: '#7f98c8', sunIntensity: 0.35,
    hemiSky: '#4a5d7c', hemiGround: '#6b4326', hemiIntensity: 0.36,
    lamps: 1.05, townWindows: 1.9, fanlight: 0.36, exposure: 1.4,
  },
};

export const timeOrder: TimeOfDay[] = ['morning', 'dusk', 'night'];
