import type { PerkId } from '../data/perks';

export type WeaponId = 'fists' | 'bat' | 'pipe' | 'knife' | 'pistol';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  range: number;
  cooldown: number;
  isRanged?: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: { id: 'fists', name: 'Fists', damage: 8, range: 1.6, cooldown: 0.45 },
  bat: { id: 'bat', name: 'Alley Bat', damage: 16, range: 2.1, cooldown: 0.55 },
  pipe: { id: 'pipe', name: 'Rusty Pipe', damage: 18, range: 2.0, cooldown: 0.6 },
  knife: { id: 'knife', name: 'Kitchen Knife', damage: 14, range: 1.7, cooldown: 0.35 },
  pistol: { id: 'pistol', name: 'Saturday Special', damage: 28, range: 12, cooldown: 0.7, isRanged: true },
};

export type NpcRole =
  | 'wanderer'
  | 'dealer_face'
  | 'buyer'
  | 'cop_patrol'
  | 'worker'
  | 'rival'
  | 'clerk'
  | 'gang';

/** What a "dealer_face" actually is once revealed */
export type DealerTruth = 'dealer' | 'cop' | 'rival' | 'worker';

export interface SaveData {
  version: 1;
  cash: number;
  product: number;
  scrap: number;
  hp: number;
  armor: number;
  maxArmor: number;
  xp: number;
  level: number;
  perkPoints: number;
  perks: Partial<Record<PerkId, number>>;
  weapon: WeaponId;
  ownedWeapons: WeaponId[];
  heat: number;
  stashCash: number;
  stashProduct: number;
  gangCount: number;
  playTime: number;
  x: number;
  z: number;
  takenIds: string[];
}

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  cash: 45,
  product: 0,
  scrap: 0,
  hp: 72,
  armor: 0,
  maxArmor: 0,
  xp: 0,
  level: 1,
  perkPoints: 0,
  perks: {},
  weapon: 'fists',
  ownedWeapons: ['fists'],
  heat: 0,
  stashCash: 0,
  stashProduct: 0,
  gangCount: 0,
  playTime: 0,
  x: 0,
  z: 6,
  takenIds: [],
};

export interface Vec2 {
  x: number;
  z: number;
}
