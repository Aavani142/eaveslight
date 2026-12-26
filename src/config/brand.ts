/**
 * Everything that names or colours the café lives here.
 * Change the name once and the sign, menu board, welcome screen and page title follow.
 */
export const brand = {
  name: 'Eaveslight',
  line: 'Come in out of the rain.',
  street: 'Low Water Lane',
  fonts: { display: 'Grenze Gotisch', text: 'Grenze' },
} as const;

/** Paint and material tints used by the 3D world. */
export const paint = {
  walnut: '#6b4429',
  oak: '#a8743f',
  oakPale: '#c0925c',
  timber: '#553621',
  boards: '#7d5735',
  olive: '#626b3c',
  oliveDeep: '#3f472c',
  bottle: '#2f3a2b',
  cream: '#eadfc6',
  plaster: '#e6d5b6',
  terracotta: '#b0603c',
  clay: '#c98a5e',
  burgundy: '#74303a',
  oxblood: '#5a2028',
  ochre: '#c0913f',
  brass: '#c99f55',
  iron: '#2b2927',
  stone: '#9a9083',
  leaf: '#4f6b35',
  leafDark: '#39502b',
} as const;
