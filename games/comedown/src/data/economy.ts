/** Tunable night-economy numbers. The sim imports this file; keep Game/items/Player in sync by using these exports. */

export const DRAIN_PER_SEC = 0.85;
export const PRODUCT_PRICE = 28;
export const PRODUCT_PRICE_MIN = 16;
export const PRODUCT_HEAL = 38;
export const PRODUCT_HIGH_SEC = 30;
export const HOUSEBAG_HEAL = 52;
export const HOUSEBAG_HIGH_SEC = 36;
export const HOUSEBAG_PRICE = 22;
export const HOUSEBAG_PRICE_MIN = 14;
export const SELL_PRICE = 42;
export const CREW_SELL_CUT = 12;
export const SCRAP_PRICE = 6;
export const HOOKUP_PRICE = 18;
export const HOOKUP_HEAL = 8;
export const START_CASH = 45;
export const START_HP = 72;
export const MAX_HP = 100;

export const CHIPS_PRICE = 4;
export const CHIPS_HEAL = 6;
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
export const PICKPOCKET_CROUCH_BONUS = 0.22;
export const PICKPOCKET_CHARM_BONUS = 0.1;
export const PICKPOCKET_LOOT_MIN = 8;
export const PICKPOCKET_LOOT_MAX = 23;
export const PICKPOCKET_XP = 7;
export const PICKPOCKET_TARGETS = 10;

export const CREW_RECRUIT_COST = 15;
export const CREW_RECRUIT_XP = 14;
export const CREW_JOB_SEC = 14;
export const CREW_SELL_SEC = 14;
export const CREW_SCRAP_RANGE = 1.85;
export const CREW_SCRAP_XP = 3;
export const CREW_SCRAP_PAY_SEC = 12;
export const CREW_MAX = 6;
export const CREW_STUCK_SEC = 3;
export const CREW_STUCK_MOVE = 0.3;
export const SCRAP_PILE_COUNT = 14;
export const SCRAP_RESPAWN_SEC = 110;
export const PLAYER_SCRAP_XP = 4;
export const SCRAP_SELL_XP = 8;
export const BUYER_DEMAND_SEC = 40;
export const BUYER_SELL_HEAT = 6;
export const DEAL_BUY_XP = 12;
export const DEAL_SELL_XP = 10;

export const SURVIVE_XP_EVERY = 12;
export const SURVIVE_XP = 3;
export const KILL_XP = 16;
export const CREW_SELL_XP = 6;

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

export function pickpocketChance(charmRank: number, crouching: boolean): number {
  return PICKPOCKET_CHANCE + charmRank * PICKPOCKET_CHARM_BONUS + (crouching ? PICKPOCKET_CROUCH_BONUS : 0);
}

export function pickpocketLoot(roll = Math.random()): number {
  return PICKPOCKET_LOOT_MIN + Math.floor(roll * (PICKPOCKET_LOOT_MAX - PICKPOCKET_LOOT_MIN + 1));
}
