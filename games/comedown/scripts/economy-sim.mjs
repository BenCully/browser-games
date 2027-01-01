#!/usr/bin/env node
/**
 * Pure-data economy simulation for COMEDOWN.
 * Reports $/min, XP/min, and HP/$ for each income and heal loop, before vs after PR 6.
 */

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
  scrapPrice: 6,
  chipsPrice: 4,
  chipsHeal: 25.6,
  chipsSec: 8,
  pickChance: 0.55,
  pickLootAvg: 15.5,
  pickXp: 7,
  pickSpamPerSec: 6,
  pickCooldown: 0,
  pickRobbedLocks: false,
  pickTargets: 10,
  crewScrapPeriod: 9,
  crewScrapPassive: true,
  crewScrapXp: 3,
  crewCount: 6,
  scrapPiles: 14,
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
};

const AFTER = {
  drain: 0.85,
  startCash: 45,
  startHp: 72,
  maxHp: 100,
  productPrice: 28,
  productHeal: 38,
  productHigh: 25,
  housebagPrice: 22,
  housebagHeal: 52,
  housebagHigh: 32,
  sellPrice: 42,
  crewSellPay: 36,
  scrapPrice: 6,
  chipsPrice: 4,
  chipsHeal: 8,
  chipsSec: 5,
  pickChance: 0.55,
  pickLootAvg: 15.5,
  pickXp: 7,
  pickSpamPerSec: 6,
  pickCooldown: 15,
  pickRobbedLocks: true,
  pickTargets: 10,
  crewScrapPeriod: 9,
  crewScrapPassive: false,
  crewScrapXp: 3,
  crewCount: 6,
  scrapPiles: 14,
  playerScrapXp: 4,
  scrapSellXp: 8,
  scratchPrice: 5,
  scratchWin: 0.22,
  scratchPrizeAvg: 8,
  scratchCap: 3,
  shotgunDmg: 54,
  shotgunCd: 0.95,
  shotgunAmmoCost: 3,
  smgDmg: 14,
  smgCd: 0.17,
  smgAmmoCost: 26 / 24,
  surviveXpPerMin: (60 / 12) * 3,
};

function hpPerDollar(heal, highSec, drain, price) {
  const effective = heal + highSec * drain;
  return effective / price;
}

function survivalCostPerMin(heal, highSec, drain, price) {
  const window = highSec + heal / drain;
  return (price / window) * 60;
}

function pickpocket(model) {
  if (!model.pickRobbedLocks) {
    const attemptsPerMin = model.pickSpamPerSec * 60;
    const successes = attemptsPerMin * model.pickChance;
    return {
      cashPerMin: successes * model.pickLootAvg,
      xpPerMin: successes * model.pickXp,
      note: `${model.pickSpamPerSec}/s G spam, no cooldown`,
    };
  }
  // One lift per civilian, then pockets stay empty. Walking the block takes ~12s per mark.
  const huntSec = 12;
  const liftsPerMin = Math.min(model.pickTargets, 60 / huntSec);
  const successes = liftsPerMin * model.pickChance;
  return {
    cashPerMin: successes * model.pickLootAvg,
    xpPerMin: successes * model.pickXp,
    note: `${model.pickCooldown}s CD + robbed lock, ${model.pickTargets} marks/night`,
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
  // Crew must stand on a pile and work 9s. Map holds 14 piles shared with the player.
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
  // Grab a pile every ~10s, sell at the yard every 4 piles.
  const pilesPerMin = 6;
  return {
    cashPerMin: pilesPerMin * model.scrapPrice,
    xpPerMin: pilesPerMin * model.playerScrapXp + (pilesPerMin / 4) * model.scrapSellXp,
    hpPerDollar: null,
    note: 'walk the 14 world piles, sell at the yard',
  };
}

function sellFlip(model) {
  // Buy a street bag, walk to a buyer, sell. ~25s cycle if the corner is real.
  const profit = model.sellPrice - model.productPrice;
  const cycles = 60 / 25;
  return {
    cashPerMin: profit * cycles,
    xpPerMin: (12 + 10) * cycles,
    note: `buy $${model.productPrice}, sell $${model.sellPrice}, 42% corners are real dealers`,
  };
}

function crewSell(model) {
  // Crew converts bags you already bought. Profit is sell pay minus street cost.
  const bagsPerMin = 60 / model.crewScrapPeriod;
  const profit = model.crewSellPay - model.productPrice;
  return {
    cashPerMin: bagsPerMin * profit,
    xpPerMin: bagsPerMin * 6,
    note: `profit after $${model.productPrice} buy; stops at 1 bag / 40 HP`,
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
  const pick = pickpocket(model);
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

  return {
    label,
    firstNightSeconds: firstNightDrain,
    chips,
    product,
    bag,
    pick,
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
  console.log('');
  console.log('Income loops');
  console.log('Loop                      $/min     XP/min    notes');
  const income = [
    ['Pickpocket', block.pick],
    ['Crew scrap (6)', block.crew],
    ['Player scrap', block.scrap],
    ['Buy/sell product', block.flip],
    ['Crew sell', block.csell],
    ['Scratchers (session $)', block.scratch],
  ];
  for (const [name, row] of income) {
    console.log(`${name.padEnd(24)} ${fmt(row.cashPerMin).padStart(8)}  ${fmt(row.xpPerMin).padStart(8)}    ${row.note}`);
  }
  console.log('');
  console.log(
    `Weapons: shotgun ${block.shotgunDps.toFixed(1)} DPS ($${block.shotgunCostPerDmg.toFixed(3)}/dmg) · SMG ${block.smgDps.toFixed(1)} DPS ($${block.smgCostPerDmg.toFixed(3)}/dmg)`,
  );
  console.log(`Survive XP: ${block.surviveXpPerMin.toFixed(1)}/min`);
}

const before = report('BEFORE (main @ 9447fff)', BEFORE);
const after = report('AFTER (PR 6 rebalance)', AFTER);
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
  ['Pickpocket XP/min', before.pick.xpPerMin, after.pick.xpPerMin],
  ['Crew scrap $/min', before.crew.cashPerMin, after.crew.cashPerMin],
  ['Crew scrap XP/min', before.crew.xpPerMin, after.crew.xpPerMin],
  ['Player scrap $/min', before.scrap.cashPerMin, after.scrap.cashPerMin],
  ['Buy/sell product $/min', before.flip.cashPerMin, after.flip.cashPerMin],
  ['Shotgun DPS', before.shotgunDps, after.shotgunDps],
  ['SMG DPS', before.smgDps, after.smgDps],
];
for (const [name, b, a] of rows) {
  console.log(`${name.padEnd(34)} ${fmt(b).padStart(8)}  ${fmt(a).padStart(8)}`);
}

if (after.chips.hpPerDollar >= after.product.hpPerDollar) {
  console.error('\nFAIL: chips still beat street product on HP/$');
  process.exit(1);
}
if (after.pick.cashPerMin > 80) {
  console.error('\nFAIL: pickpocket still prints cash');
  process.exit(1);
}
if (after.crew.cashPerMin > 90) {
  console.error('\nFAIL: crew scrap still prints cash');
  process.exit(1);
}
console.log('\neconomy simulation passed');
