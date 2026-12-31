export type PerkId =
  | 'weapon_damage'
  | 'weapon_speed'
  | 'stash'
  | 'armor'
  | 'gang'
  | 'cop_tells'
  | 'slow_drain'
  | 'sprint'
  | 'scrap_sense'
  | 'charm';

export interface PerkDef {
  id: PerkId;
  name: string;
  description: string;
  maxRank: number;
}

export const PERKS: PerkDef[] = [
  {
    id: 'weapon_damage',
    name: 'Heavier Hands',
    description: '+25% weapon damage per rank. Fists included, ego optional.',
    maxRank: 3,
  },
  {
    id: 'weapon_speed',
    name: 'Quick Draw Ego',
    description: 'Swing / shoot faster. Style points still zero.',
    maxRank: 3,
  },
  {
    id: 'stash',
    name: 'Stash Spot',
    description: 'Unlock a safe alley stash for cash & product. Heat can\'t take what\'s buried.',
    maxRank: 1,
  },
  {
    id: 'armor',
    name: 'Thrifting Trauma',
    description: 'Gain armor plates. Fashion is pain; pain is optional.',
    maxRank: 3,
  },
  {
    id: 'gang',
    name: 'Form a Crew',
    description: 'Recruit street NPCs. They fight, sell, and scrap for you.',
    maxRank: 1,
  },
  {
    id: 'cop_tells',
    name: 'Badge Radar',
    description: 'Stronger visual tells on undercover cops. Trust issues: upgraded.',
    maxRank: 2,
  },
  {
    id: 'slow_drain',
    name: 'Longer Comeup',
    description: 'HP drains slower while coming down.',
    maxRank: 3,
  },
  {
    id: 'sprint',
    name: 'Alley Turbo',
    description: 'Sprint harder and keep more wind. Shift already works; this makes it meaner.',
    maxRank: 1,
  },
  {
    id: 'scrap_sense',
    name: 'Junk Magnet',
    description: 'Scrap piles glow. Your standards remain underground.',
    maxRank: 1,
  },
  {
    id: 'charm',
    name: 'Smooth Criminal-ish',
    description: 'Better sell prices and cheaper product.',
    maxRank: 2,
  },
];

export const XP_PER_LEVEL = [0, 55, 120, 200, 300, 420, 560, 720, 900, 1100];

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level - 1 < XP_PER_LEVEL.length) return XP_PER_LEVEL[level - 1]!;
  return 1000 + (level - 10) * 280;
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 20) level++;
  return level;
}
