#!/usr/bin/env node
/**
 * Pure-data economy simulation for COMEDOWN.
 * AFTER numbers come from src/data/economy.ts and weapon defs in types.ts.
 */

import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'comedown-economy-'));
const outfile = join(dir, 'economy.mjs');

await build({
  stdin: {
    contents: `
      export * from './src/data/economy.ts';
      export { WEAPONS, AMMO_PACKS } from './src/game/types.ts';
      export { NPC_SPAWNS } from './src/game/layout.ts';
    `,
    resolveDir: new URL('..', import.meta.url).pathname,
    sourcefile: 'economy-sim-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'silent',
});

const live = await import(pathToFileURL(outfile).href);
rmSync(dir, { recursive: true, force: true });

const BUYER_COUNT = live.NPC_SPAWNS.filter((n) => n.role === 'buyer').length;
const PICK_TARGETS = live.NPC_SPAWNS.filter((n) => n.role === 'wanderer' || n.role === 'buyer').length;
const shotgun = live.WEAPONS.shotgun;
const smg = live.WEAPONS.smg;
const shotgunAmmo = live.AMMO_PACKS.find((p) => p.id === 'shotgun');
const smgAmmo = live.AMMO_PACKS.find((p) => p.id === 'smg');

const BEFORE = {
  drain: 0.85,
  startCash: 45,
  startHp: 72,
  maxHp: 100,
  productPrice: 28,
  productHeal: 38,
  productHigh: 0,
  housebagPrice: 22,
  housebagHeal: 52,
  housebagHigh: 0,
  sellPrice: 42,
  crewSellPay: 36,
  crewSellSec: 9,
  scrapPrice: 6,
  chipsPrice: 4,
  chipsHeal: 25.6,
  pickChance: 0.55,
  pickCrouchChance: 0.55,
  pickLootAvg: 15.5,
  pickXp: 7,
  pickSpamPerSec: 6,
  pickCooldown: 0,
  pickRobbedLocks: false,
  pickTargets: 10,
  crewScrapPeriod: 9,
  crewScrapPassive: true,
  crewScrapRespawn: false,
  crewScrapPaySec: 9,
  crewScrapXp: 3,
  crewCount: 6,
  scrapPiles: 14,
  scrapRespawnSec: Infinity,
  playerScrapXp: 4,
  scrapSellXp: 8,
  scratchPrice: 5,
  scratchWin: 0.22,
  scratchPrizeAvg: 8,
  scratchCap: Infinity,
  shotgunDmg: 42,
  shotgunCd: 1.05,
  shotgunAmmoCost: 4,
  smgDmg: 16,
  smgCd: 0.16,
  smgAmmoCost: 22 / 24,
  surviveXpPerMin: (60 / 12) * 3,
  buyerCount: 4,
  buyerDemandSec: 0,
  buyerSellHeat: 0,
  bulkFlip: true,
};

const AFTER = {
  drain: live.DRAIN_PER_SEC,
  startCash: live.START_CASH,
  startHp: live.START_HP,
  maxHp: live.MAX_HP,
  productPrice: live.PRODUCT_PRICE,
  productHeal: live.PRODUCT_HEAL,
  productHigh: live.PRODUCT_HIGH_SEC,
  housebagPrice: live.HOUSEBAG_PRICE,
  housebagHeal: live.HOUSEBAG_HEAL,
  housebagHigh: live.HOUSEBAG_HIGH_SEC,
  sellPrice: live.SELL_PRICE,
  crewSellPay: live.SELL_PRICE - live.CREW_SELL_CUT,
  crewSellSec: live.CREW_SELL_SEC,
  scrapPrice: live.SCRAP_PRICE,
  chipsPrice: live.CHIPS_PRICE,
  chipsHeal: live.CHIPS_HEAL,
  pickChance: live.pickpocketChance(0, false),
  pickCrouchChance: live.pickpocketChance(0, true),
  pickLootAvg: (live.PICKPOCKET_LOOT_MIN + live.PICKPOCKET_LOOT_MAX) / 2,
  pickXp: live.PICKPOCKET_XP,
  pickSpamPerSec: 6,
  pickCooldown: live.PICKPOCKET_CD,
  pickRobbedLocks: true,
  pickTargets: PICK_TARGETS,
  crewScrapPeriod: live.CREW_JOB_SEC,
  crewScrapPassive: false,
  crewScrapRespawn: true,
  crewScrapPaySec: live.CREW_SCRAP_PAY_SEC,
  crewScrapXp: live.CREW_SCRAP_XP,
  crewCount: live.CREW_MAX,
  scrapPiles: live.SCRAP_PILE_COUNT,
  scrapRespawnSec: live.SCRAP_RESPAWN_SEC,
  playerScrapXp: live.PLAYER_SCRAP_XP,
  scrapSellXp: live.SCRAP_SELL_XP,
  scratchPrice: live.SCRATCHER_PRICE,
  scratchWin: live.SCRATCHER_WIN,
  scratchPrizeAvg: (live.SCRATCHER_PRIZE_MIN + live.SCRATCHER_PRIZE_MAX) / 2,
  scratchCap: live.SCRATCHER_CAP,
  shotgunDmg: shotgun.damage * (shotgun.pellets ?? 1),
  shotgunCd: shotgun.cooldown,
  shotgunAmmoCost: shotgunAmmo.price / shotgunAmmo.rounds,
  smgDmg: smg.damage,
  smgCd: smg.cooldown,
  smgAmmoCost: smgAmmo.price / smgAmmo.rounds,
  surviveXpPerMin: (60 / live.SURVIVE_XP_EVERY) * live.SURVIVE_XP,
  buyerCount: BUYER_COUNT,
  buyerDemandSec: live.BUYER_DEMAND_SEC,
  buyerSellHeat: live.BUYER_SELL_HEAT,
  bulkFlip: false,
};

function hpPerDollar(heal, highSec, drain, price) {
  const effective = heal + highSec * drain;
  return effective / price;
}

function survivalCostPerMin(heal, highSec, drain, price) {
  const window = highSec + heal / drain;
  return (price / window) * 60;
}

function pickpocket(model, crouching = false) {
  const chance = crouching ? model.pickCrouchChance : model.pickChance;
  if (!model.pickRobbedLocks) {
    const attemptsPerMin = model.pickSpamPerSec * 60;
    const successes = attemptsPerMin * chance;
    return {
      cashPerMin: successes * model.pickLootAvg,
      xpPerMin: successes * model.pickXp,
      note: `${model.pickSpamPerSec}/s G spam, no cooldown`,
    };
  }
  const huntSec = 12;
  const liftsPerMin = Math.min(model.pickTargets, 60 / huntSec);
  const successes = liftsPerMin * chance;
  return {
    cashPerMin: successes * model.pickLootAvg,
    xpPerMin: successes * model.pickXp,
    note: `${model.pickCooldown}s CD + robbed lock, ${crouching ? 'crouch' : 'stand'} ${chance.toFixed(2)}, ${model.pickTargets} marks/night`,
  };
}

function crewScrap(model) {
  if (model.crewScrapPassive) {
    const ticks = 60 / model.crewScrapPeriod;
    const scrap = ticks * model.crewCount;
    return {
      cashPerMin: scrap * model.scrapPrice,
      xpPerMin: ticks * model.crewCount * model.crewScrapXp,
      note: `${model.crewCount} crew AFK, payout ignores position`,
    };
  }
  if (model.crewScrapRespawn) {
    const pilesPerMin = 60 / model.crewScrapPaySec;
    const mapCap = (model.scrapPiles * 60) / model.scrapRespawnSec;
    const rate = Math.min(pilesPerMin, mapCap);
    return {
      cashPerMin: rate * model.scrapPrice,
      xpPerMin: rate * model.crewScrapXp,
      note: `${model.crewCount} crew reach piles; ${model.crewScrapPaySec}s global haul, piles respawn ${model.scrapRespawnSec}s`,
    };
  }
  const collectSec = model.crewScrapPeriod + 8;
  const crewCap = Math.min(model.crewCount, model.scrapPiles);
  const pilesPerMin = Math.min(model.scrapPiles, (crewCap * 60) / collectSec);
  const minutesToClear = model.scrapPiles / pilesPerMin;
  return {
    cashPerMin: pilesPerMin * model.scrapPrice,
    xpPerMin: pilesPerMin * model.crewScrapXp,
    note: `must reach piles; ${model.scrapPiles} piles total, map dry in ~${minutesToClear.toFixed(1)} min`,
    onceCash: model.scrapPiles * model.scrapPrice,
  };
}

function playerScrap(model) {
  const walkPilesPerMin = 6;
  const respawnCap = Number.isFinite(model.scrapRespawnSec)
    ? (model.scrapPiles * 60) / model.scrapRespawnSec
    : walkPilesPerMin;
  const pilesPerMin = Math.min(walkPilesPerMin, respawnCap);
  return {
    cashPerMin: pilesPerMin * model.scrapPrice,
    xpPerMin: pilesPerMin * model.playerScrapXp + (pilesPerMin / 4) * model.scrapSellXp,
    note: Number.isFinite(model.scrapRespawnSec)
      ? `walk piles, sell at the yard; respawn ${model.scrapRespawnSec}s`
      : 'walk the 14 world piles, sell at the yard',
  };
}

function sellFlip(model) {
  const profit = model.sellPrice - model.productPrice;
  if (model.bulkFlip) {
    const bagsPerMin = 60 / 4.95 * 5 / 5;
    // Review measured 5 bags in ~4.95s between adjacent dealer and buyer.
    const bulkBagsPerMin = (5 / 4.95) * 60;
    return {
      cashPerMin: profit * bulkBagsPerMin,
      xpPerMin: (12 + 10) * bulkBagsPerMin,
      adjacentCashPerMin: profit * bulkBagsPerMin,
      note: `bulk flip, no buyer cap; adjacent pair ~$849/min live`,
    };
  }
  const adjacentBagsPerMin = 60 / model.buyerDemandSec;
  const allBuyerBagsPerMin = (model.buyerCount * 60) / model.buyerDemandSec;
  return {
    cashPerMin: profit * allBuyerBagsPerMin,
    xpPerMin: (live.DEAL_BUY_XP + live.DEAL_SELL_XP) * allBuyerBagsPerMin,
    adjacentCashPerMin: profit * adjacentBagsPerMin,
    note: `1 bag/buyer/${model.buyerDemandSec}s + ${model.buyerSellHeat} heat; ${model.buyerCount} buyers, adjacent pair capped`,
  };
}

function crewSell(model) {
  const bagsPerMin = (model.crewCount * 60) / model.crewSellSec;
  const profit = model.crewSellPay - model.productPrice;
  return {
    cashPerMin: bagsPerMin * profit,
    xpPerMin: bagsPerMin * 6,
    note: `${model.crewCount} crew, ${model.crewSellSec}s each; profit after $${model.productPrice} buy; stops at 1 bag / 40 HP`,
  };
}

function scratchers(model) {
  const ev = model.scratchWin * model.scratchPrizeAvg - model.scratchPrice;
  const uses = Number.isFinite(model.scratchCap) ? model.scratchCap : 12;
  return {
    cashPerMin: ev * uses,
    xpPerMin: 0,
    note: Number.isFinite(model.scratchCap)
      ? `EV $${ev.toFixed(2)} · shop cap ${model.scratchCap}/night`
      : `EV $${ev.toFixed(2)} · shop sells past the 3-use cap`,
    ev,
  };
}

function healRow(name, price, heal, high, drain) {
  return {
    name,
    price,
    heal,
    high,
    hpPerDollar: hpPerDollar(heal, high, drain, price),
    surviveCostPerMin: survivalCostPerMin(heal, high, drain, price),
    cashPerMin: -survivalCostPerMin(heal, high, drain, price),
    xpPerMin: 0,
  };
}

function report(label, model) {
  const pick = pickpocket(model, false);
  const pickCrouch = pickpocket(model, true);
  const crew = crewScrap(model);
  const scrap = playerScrap(model);
  const flip = sellFlip(model);
  const csell = crewSell(model);
  const scratch = scratchers(model);
  const chips = healRow('Hot Chips', model.chipsPrice, model.chipsHeal, 0, model.drain);
  const product = healRow('Street product', model.productPrice, model.productHeal, model.productHigh, model.drain);
  const bag = healRow('Back-room bag', model.housebagPrice, model.housebagHeal, model.housebagHigh, model.drain);
  const shotgunDps = model.shotgunDmg / model.shotgunCd;
  const smgDps = model.smgDmg / model.smgCd;
  const firstNightDrain = model.startHp / model.drain;
  const drainRanks = [0, 1, 2, 3].map((rank) => {
    const drain = model.drain * (1 - rank * 0.18);
    return {
      rank,
      drain,
      chips: hpPerDollar(model.chipsHeal, 0, drain, model.chipsPrice),
      product: hpPerDollar(model.productHeal, model.productHigh, drain, model.productPrice),
    };
  });

  return {
    label,
    firstNightSeconds: firstNightDrain,
    chips,
    product,
    bag,
    pick,
    pickCrouch,
    crew,
    scrap,
    flip,
    csell,
    scratch,
    shotgunDps,
    smgDps,
    shotgunCostPerDmg: model.shotgunAmmoCost / model.shotgunDmg,
    smgCostPerDmg: model.smgAmmoCost / model.smgDmg,
    surviveXpPerMin: model.surviveXpPerMin,
    drainRanks,
  };
}

function fmt(n, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const sign = n < 0 ? '-' : '';
  return `${sign}${Math.abs(n).toFixed(digits)}`;
}

function print(block) {
  console.log(`\n=== ${block.label} ===`);
  console.log(`First-night drain: ${block.firstNightSeconds.toFixed(1)}s from ${BEFORE.startHp} HP with no heal`);
  console.log('');
  console.log('Heal loops (HP/$ counts drain-pause as saved HP; $/min is cost to hold the bar)');
  console.log('Loop                 HP/$    survive $/min    raw heal    high');
  for (const row of [block.chips, block.product, block.bag]) {
    console.log(
      `${row.name.padEnd(20)} ${fmt(row.hpPerDollar).padStart(6)}    ${fmt(row.surviveCostPerMin).padStart(10)}    ${fmt(row.heal, 1).padStart(7)}    ${String(row.high).padStart(4)}s`,
    );
  }
  console.log('Longer Comeup HP/$');
  for (const row of block.drainRanks) {
    console.log(
      `  rank ${row.rank} drain ${row.drain.toFixed(3)}  chips ${fmt(row.chips)}  product ${fmt(row.product)}`,
    );
  }
  console.log('');
  console.log('Income loops');
  console.log('Loop                      $/min     XP/min    notes');
  const income = [
    ['Pickpocket stand', block.pick],
    ['Pickpocket crouch', block.pickCrouch],
    ['Crew scrap (6)', block.crew],
    ['Player scrap', block.scrap],
    ['Buy/sell product', block.flip],
    ['Crew sell', block.csell],
    ['Scratchers (session $)', block.scratch],
  ];
  for (const [name, row] of income) {
    console.log(`${name.padEnd(24)} ${fmt(row.cashPerMin).padStart(8)}  ${fmt(row.xpPerMin).padStart(8)}    ${row.note}`);
  }
  if (block.flip.adjacentCashPerMin != null) {
    console.log(`Adjacent dealer/buyer     ${fmt(block.flip.adjacentCashPerMin).padStart(8)}`);
  }
  console.log('');
  console.log(
    `Weapons: shotgun ${block.shotgunDps.toFixed(1)} DPS ($${block.shotgunCostPerDmg.toFixed(3)}/dmg) · SMG ${block.smgDps.toFixed(1)} DPS ($${block.smgCostPerDmg.toFixed(3)}/dmg)`,
  );
  console.log(`Survive XP: ${block.surviveXpPerMin.toFixed(1)}/min`);
}

const before = report('BEFORE (main @ 9447fff)', BEFORE);
const after = report('AFTER (PR 6 review fixes)', AFTER);
print(before);
print(after);

console.log('\n=== BEFORE / AFTER ===');
console.log('Metric                              Before      After');
const rows = [
  ['Hot Chips HP/$', before.chips.hpPerDollar, after.chips.hpPerDollar],
  ['Street product HP/$', before.product.hpPerDollar, after.product.hpPerDollar],
  ['Back-room bag HP/$', before.bag.hpPerDollar, after.bag.hpPerDollar],
  ['Chips survive $/min', before.chips.surviveCostPerMin, after.chips.surviveCostPerMin],
  ['Product survive $/min', before.product.surviveCostPerMin, after.product.surviveCostPerMin],
  ['Pickpocket $/min', before.pick.cashPerMin, after.pick.cashPerMin],
  ['Pickpocket crouch $/min', before.pickCrouch.cashPerMin, after.pickCrouch.cashPerMin],
  ['Pickpocket XP/min', before.pick.xpPerMin, after.pick.xpPerMin],
  ['Crew scrap $/min', before.crew.cashPerMin, after.crew.cashPerMin],
  ['Crew scrap XP/min', before.crew.xpPerMin, after.crew.xpPerMin],
  ['Player scrap $/min', before.scrap.cashPerMin, after.scrap.cashPerMin],
  ['Buy/sell product $/min', before.flip.cashPerMin, after.flip.cashPerMin],
  ['Adjacent flip $/min', before.flip.adjacentCashPerMin, after.flip.adjacentCashPerMin],
  ['Crew sell $/min', before.csell.cashPerMin, after.csell.cashPerMin],
  ['Shotgun DPS', before.shotgunDps, after.shotgunDps],
  ['SMG DPS', before.smgDps, after.smgDps],
];
for (const [name, b, a] of rows) {
  console.log(`${name.padEnd(34)} ${fmt(b).padStart(8)}  ${fmt(a).padStart(8)}`);
}

const printers = [];
if (after.chips.hpPerDollar >= after.product.hpPerDollar) printers.push('chips beat street product on HP/$');
for (const row of after.drainRanks) {
  if (row.chips >= row.product) printers.push(`chips beat product at Longer Comeup rank ${row.rank}`);
}
if (after.pick.cashPerMin > 80) printers.push(`pickpocket stand ${after.pick.cashPerMin.toFixed(1)}/min`);
if (after.pickCrouch.cashPerMin > 90) printers.push(`pickpocket crouch ${after.pickCrouch.cashPerMin.toFixed(1)}/min`);
if (after.crew.cashPerMin > 40) printers.push(`crew scrap ${after.crew.cashPerMin.toFixed(1)}/min`);
if (after.crew.cashPerMin < 20) printers.push(`crew scrap too weak ${after.crew.cashPerMin.toFixed(1)}/min`);
if (after.scrap.cashPerMin > 90) printers.push(`player scrap ${after.scrap.cashPerMin.toFixed(1)}/min`);
if (after.flip.adjacentCashPerMin > 40) printers.push(`adjacent flip ${after.flip.adjacentCashPerMin.toFixed(1)}/min`);
if (after.flip.cashPerMin > 100) printers.push(`all-buyer flip ${after.flip.cashPerMin.toFixed(1)}/min`);
if (after.csell.cashPerMin > 90) printers.push(`crew sell ${after.csell.cashPerMin.toFixed(1)}/min`);
if (after.scratch.ev > 0) printers.push('scratcher EV positive');

if (printers.length) {
  console.error('\nFAIL: loop still prints cash or heal balance inverted');
  for (const row of printers) console.error(`  - ${row}`);
  process.exit(1);
}
console.log('\neconomy simulation passed');
