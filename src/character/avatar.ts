import { paint } from '../config/brand';

/**
 * Describes how a person looks. Customisation later only needs to edit one of these;
 * the rig and the animations never change.
 */
export interface AvatarLook {
  height: number;
  skin: string;
  hair: { color: string; style: 'bob' | 'short' | 'bun' };
  top: { color: string; trim: string };
  trousers: string;
  shoes: string;
  scarf?: string;
  apron?: string;
}

export const visitorLook: AvatarLook = {
  height: 1.68,
  skin: '#c98f68',
  hair: { color: '#2e1c14', style: 'bob' },
  top: { color: paint.ochre, trim: '#a67a30' },
  trousers: '#3b4350',
  shoes: '#5a3422',
  scarf: paint.burgundy,
};

export const hostLook: AvatarLook = {
  height: 1.74,
  skin: '#8a5a3e',
  hair: { color: '#1b1412', style: 'bun' },
  top: { color: '#e4d6ba', trim: '#cdbb98' },
  trousers: '#4a3528',
  shoes: '#2a1d16',
  apron: paint.oliveDeep,
};

export const baristaLook: AvatarLook = {
  height: 1.79,
  skin: '#e0ac85',
  hair: { color: '#7a4524', style: 'short' },
  top: { color: '#7a4a3a', trim: '#643a2d' },
  trousers: '#33302c',
  shoes: '#2a1d16',
  apron: paint.burgundy,
};
