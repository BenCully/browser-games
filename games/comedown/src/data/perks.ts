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

export type PerkLane = 'economy' | 'combat' | 'utility';

export interface PerkDef {
  id: PerkId;
  name: string;
  description: string;
  maxRank: number;
  lane: PerkLane;
}

export const PERKS: PerkDef[] = [
  {
    id: 'weapon_damage',
    name: 'Heavier Hands',
    description: '+25% weapon damage per rank. Fists included, ego optional.',
    maxRank: 3,
    lane: 'combat',
  },
  {
    id: 'weapon_speed',
    name: 'Quick Draw Ego',
    description: 'Swing / shoot faster. Style points still zero.',
    maxRank: 3,
    lane: 'combat',
  },
  {
    id: 'stash',
    name: 'Stash Spot',
    description: 'Unlock a safe alley stash for cash & product. Heat can\'t take what\'s buried.',
    maxRank: 1,
    lane: 'utility',
  },
  {
    id: 'armor',
    name: 'Thrifting Trauma',
    description: 'Gain armor plates. Fashion is pain; pain is optional.',
    maxRank: 3,
    lane: 'combat',
  },
  {
    id: 'gang',
    name: 'Form a Crew',
    description: 'Recruit street NPCs. They fight, sell, and haul scrap they actually reach.',
    maxRank: 1,
    lane: 'economy',
  },
  {
    id: 'cop_tells',
    name: 'Badge Radar',
    description: 'Stronger visual tells on undercover cops. Trust issues: upgraded.',
    maxRank: 2,
    lane: 'combat',
  },
  {
    id: 'slow_drain',
    name: 'Longer Comeup',
    description: 'HP drains slower while coming down.',
    maxRank: 3,
    lane: 'utility',
  },
  {
    id: 'sprint',
    name: 'Alley Turbo',
    description: 'Sprint harder and keep more wind. Shift already works; this makes it meaner.',
    maxRank: 1,
    lane: 'utility',
  },
  {
    id: 'scrap_sense',
    name: 'Junk Magnet',
    description: 'Scrap piles glow. Your standards remain underground.',
    maxRank: 1,
    lane: 'economy',
  },
  {
    id: 'charm',
    name: 'Smooth Criminal-ish',
    description: 'Better sell prices and cheaper product.',
    maxRank: 2,
    lane: 'economy',
  },
];

export const PERK_LANE_LABEL: Record<PerkLane, string> = {
  economy: 'Economy',
  combat: 'Combat / stealth',
  utility: 'Utility',
};

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/** Three-card draft: one economy, one combat/stealth, one utility when those lanes still have ranks. */
export function draftPerks(ranks: Partial<Record<PerkId, number>>, rng: () => number = Math.random): PerkDef[] {
  const avail = PERKS.filter((p) => (ranks[p.id] ?? 0) < p.maxRank);
  const picked: PerkDef[] = [];
  for (const lane of ['economy', 'combat', 'utility'] as PerkLane[]) {
    const pool = shuffle(
      avail.filter((p) => p.lane === lane && !picked.includes(p)),
      rng,
    );
    if (pool[0]) picked.push(pool[0]);
  }
  if (picked.length < 3) {
    for (const perk of shuffle(
      avail.filter((p) => !picked.includes(p)),
      rng,
    )) {
      picked.push(perk);
      if (picked.length >= 3) break;
    }
  }
  return picked;
}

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
