import { START_CASH, START_HP } from '../data/economy';
import type { ItemId } from '../data/items';
import type { PerkId } from '../data/perks';
import { DEFAULT_ONBOARDING, type OnboardingTicks } from './wayfind';
import { DEFAULT_NIGHT } from './night';

export type WeaponId = 'fists' | 'bat' | 'pipe' | 'knife' | 'pistol' | 'shotgun' | 'smg';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  range: number;
  cooldown: number;
  isRanged?: boolean;
  pellets?: number;
  spread?: number;
  knockback?: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: { id: 'fists', name: 'Fists', damage: 8, range: 1.6, cooldown: 0.45 },
  bat: { id: 'bat', name: 'Alley Bat', damage: 18, range: 2.1, cooldown: 0.52 },
  pipe: { id: 'pipe', name: 'Rusty Pipe', damage: 20, range: 2.0, cooldown: 0.58 },
  knife: { id: 'knife', name: 'Kitchen Knife', damage: 12, range: 1.7, cooldown: 0.38 },
  pistol: { id: 'pistol', name: 'Saturday Special', damage: 28, range: 12, cooldown: 0.7, isRanged: true },
  shotgun: {
    id: 'shotgun',
    name: 'Porch Sweeper',
    damage: 9,
    range: 9,
    cooldown: 0.95,
    isRanged: true,
    pellets: 6,
    spread: 0.55,
    knockback: 1.35,
  },
  smg: { id: 'smg', name: 'Corner Chatter', damage: 14, range: 11, cooldown: 0.17, isRanged: true },
};

export const SHOP_GUNS: Array<{ id: WeaponId; price: number; level: number; ammo: number }> = [
  { id: 'pistol', price: 55, level: 1, ammo: 12 },
  { id: 'shotgun', price: 120, level: 2, ammo: 6 },
  { id: 'smg', price: 170, level: 3, ammo: 28 },
];

export const AMMO_PACKS: Array<{ id: WeaponId; price: number; rounds: number }> = [
  { id: 'pistol', price: 18, rounds: 12 },
  { id: 'shotgun', price: 18, rounds: 6 },
  { id: 'smg', price: 26, rounds: 24 },
];

export type NpcRole =
  | 'wanderer'
  | 'dealer_face'
  | 'buyer'
  | 'cop_patrol'
  | 'worker'
  | 'rival'
  | 'clerk'
  | 'gun_clerk'
  | 'bodega_clerk'
  | 'trap_dealer'
  | 'barber'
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
  ammo: Partial<Record<WeaponId, number>>;
  heat: number;
  stashCash: number;
  stashProduct: number;
  stashAmmo: Partial<Record<WeaponId, number>>;
  stashWeapon: WeaponId | null;
  hasBoard: boolean;
  gangCount: number;
  playTime: number;
  x: number;
  z: number;
  takenIds: string[];
  items: Partial<Record<ItemId, number>>;
  quest: 'none' | 'carry' | 'done';
  fadeNight: boolean;
  scratchUsed: number;
  crew: Array<{ name: string; job: 'follow' | 'sell' | 'scrap' }>;
  npcTruth: Record<string, DealerTruth>;
  npcRevealed: string[];
  npcDown: string[];
  highLeft: number;
  npcRobbed: string[];
  npcPickCd: Record<string, number>;
  scratchCd: number;
  pendingDraft: PerkId[];
  scrapGone: Record<string, number>;
  buyerCd: Record<string, number>;
  onboarding: OnboardingTicks;
  onboardingDismissed: boolean;
  nightClock: number;
  nightIndex: number;
  atDawn: boolean;
  nightCash0: number;
  nightXp0: number;
  nightCashEarned: number;
  nightBags: number;
  nightFights: number;
  nightFightIds: string[];
}

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  cash: START_CASH,
  product: 0,
  scrap: 0,
  hp: START_HP,
  armor: 0,
  maxArmor: 0,
  xp: 0,
  level: 1,
  perkPoints: 0,
  perks: {},
  weapon: 'fists',
  ownedWeapons: ['fists'],
  ammo: {},
  heat: 0,
  stashCash: 0,
  stashProduct: 0,
  stashAmmo: {},
  stashWeapon: null,
  hasBoard: false,
  gangCount: 0,
  playTime: 0,
  x: -8.8,
  z: 10.6,
  takenIds: [],
  items: {},
  quest: 'none',
  fadeNight: false,
  scratchUsed: 0,
  crew: [],
  npcTruth: {},
  npcRevealed: [],
  npcDown: [],
  highLeft: 0,
  npcRobbed: [],
  npcPickCd: {},
  scratchCd: 0,
  pendingDraft: [],
  scrapGone: {},
  buyerCd: {},
  onboarding: { ...DEFAULT_ONBOARDING },
  onboardingDismissed: false,
  nightClock: DEFAULT_NIGHT.nightClock,
  nightIndex: DEFAULT_NIGHT.nightIndex,
  atDawn: DEFAULT_NIGHT.atDawn,
  nightCash0: DEFAULT_NIGHT.nightCash0,
  nightXp0: DEFAULT_NIGHT.nightXp0,
  nightCashEarned: DEFAULT_NIGHT.nightCashEarned,
  nightBags: DEFAULT_NIGHT.nightBags,
  nightFights: DEFAULT_NIGHT.nightFights,
  nightFightIds: [...DEFAULT_NIGHT.nightFightIds],
};

export interface Vec2 {
  x: number;
  z: number;
}
