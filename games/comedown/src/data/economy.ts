/** Tunable night-economy numbers. Keep in sync with scripts/economy-sim.mjs AFTER. */

export const DRAIN_PER_SEC = 0.85;
export const PRODUCT_PRICE = 28;
export const PRODUCT_PRICE_MIN = 16;
export const PRODUCT_HEAL = 38;
export const PRODUCT_HIGH_SEC = 25;
export const HOUSEBAG_HEAL = 52;
export const HOUSEBAG_HIGH_SEC = 32;
export const HOUSEBAG_PRICE = 22;
export const HOUSEBAG_PRICE_MIN = 14;
export const SELL_PRICE = 42;
export const CREW_SELL_CUT = 6;
export const SCRAP_PRICE = 6;
export const HOOKUP_PRICE = 18;
export const HOOKUP_HEAL = 8;
export const START_CASH = 45;
export const START_HP = 72;
export const MAX_HP = 100;

export const CHIPS_PRICE = 4;
export const CHIPS_HEAL = 8;
export const CHIPS_REGEN_SEC = 5;
export const CHIPS_REGEN_RATE = CHIPS_HEAL / CHIPS_REGEN_SEC;
export const SODA_PRICE = 3;
export const SMOKES_PRICE = 6;
export const SMOKES_SEC = 22;
export const SCRATCHER_PRICE = 5;
export const SCRATCHER_CAP = 3;
export const SCRATCHER_CD = 20;
export const SCRATCHER_WIN = 0.22;
export const SCRATCHER_PRIZE_MIN = 4;
export const SCRATCHER_PRIZE_MAX = 12;
export const LUCK_SEC = 40;

export const PICKPOCKET_CD = 15;
export const PICKPOCKET_CHANCE = 0.55;
export const PICKPOCKET_LOOT_MIN = 8;
export const PICKPOCKET_LOOT_MAX = 23;
export const PICKPOCKET_XP = 7;
export const PICKPOCKET_TARGETS = 10;

export const CREW_RECRUIT_COST = 15;
export const CREW_RECRUIT_XP = 14;
export const CREW_JOB_SEC = 9;
export const CREW_SCRAP_RANGE = 1.85;
export const CREW_SCRAP_XP = 3;
export const CREW_MAX = 6;
export const SCRAP_PILE_COUNT = 14;
export const PLAYER_SCRAP_XP = 4;
export const SCRAP_SELL_XP = 8;

export const SURVIVE_XP_EVERY = 12;
export const SURVIVE_XP = 3;

export function productBuyPrice(charmRank: number): number {
  return Math.max(PRODUCT_PRICE_MIN, PRODUCT_PRICE - charmRank * 4);
}

export function productSellPrice(charmRank: number): number {
  return SELL_PRICE + charmRank * 6;
}

export function housebagPrice(charmRank: number): number {
  return Math.max(HOUSEBAG_PRICE_MIN, HOUSEBAG_PRICE - charmRank * 2);
}

export function drainRate(slowDrainRank: number): number {
  return DRAIN_PER_SEC * (1 - slowDrainRank * 0.18);
}
