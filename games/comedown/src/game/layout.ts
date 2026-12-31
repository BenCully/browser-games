import type { AABB } from './Collision';
import type { NpcRole, WeaponId } from './types';

/** Default new-game spawn, clear of the parked car and lamp behind the opening camera. */
export const PLAYER_SPAWN = { x: -8.8, z: 10.6 };

/** Sell-job crew wait here, east of the alley fence on open pavement. */
export const SELL_SPOT = { x: 17.0, z: 14.6 };

export const STASH_SPOT = { x: 19.6, z: 17.8 };

/** East-face vine plane, flush with the chain-link at x = 15.40. */
export const ALLEY_VINE_X = 15.48;
export const ALLEY_FENCE_X = 15.4;

export interface NpcSpawn {
  role: NpcRole;
  x: number;
  z: number;
  name: string;
}

export const NPC_SPAWNS: NpcSpawn[] = [
  { role: 'dealer_face', x: 13.4, z: -18, name: 'Corner Face' },
  { role: 'dealer_face', x: -11.4, z: 10.4, name: 'Alley Face' },
  { role: 'dealer_face', x: 17.2, z: 8.6, name: 'Fence Face' },
  { role: 'dealer_face', x: -13.2, z: 24, name: 'South Face' },
  { role: 'dealer_face', x: 18.2, z: -16, name: 'Court Face' },
  { role: 'dealer_face', x: -22, z: -13.2, name: 'West Face' },
  { role: 'buyer', x: 17.0, z: 14.6, name: 'Tuesday' },
  { role: 'buyer', x: -10, z: -6.6, name: 'Needles' },
  { role: 'buyer', x: 14, z: -16, name: 'Softserve' },
  { role: 'buyer', x: -12.6, z: 20, name: 'Coupon' },
  { role: 'cop_patrol', x: 13.4, z: -20, name: 'Officer Maybe' },
  { role: 'cop_patrol', x: 17.6, z: 17.4, name: 'Officer Cardio' },
  { role: 'rival', x: -12.6, z: -18, name: 'Brick' },
  { role: 'rival', x: 24, z: 14, name: 'Loose Screw' },
  { role: 'worker', x: 16.9, z: -9.8, name: 'Velvet' },
  { role: 'worker', x: -13.0, z: 16.5, name: 'Night Shift' },
  { role: 'wanderer', x: -10.4, z: 9.8, name: 'Bus Misser' },
  { role: 'wanderer', x: -8, z: 12.4, name: 'Cousin' },
  { role: 'wanderer', x: 10, z: -6.6, name: 'Sidewalk Phil' },
  { role: 'wanderer', x: -32.4, z: -6.6, name: 'L Train Larry' },
  { role: 'wanderer', x: 6.6, z: 26.0, name: 'Hot Cheeto' },
  { role: 'wanderer', x: -32.2, z: 29.4, name: 'Scrap Neighbor' },
  { role: 'clerk', x: 16.9, z: 6.6, name: 'Register Reggie' },
  { role: 'gun_clerk', x: 16.5, z: 25.85, name: 'Clip Joint Carl' },
  { role: 'bodega_clerk', x: -44.8, z: 22.4, name: 'Owl Mart Odie' },
  { role: 'trap_dealer', x: 44.8, z: -28.2, name: 'Back Room Bo' },
  { role: 'barber', x: 44.8, z: 42.0, name: 'Clipper Cass' },
];

export const SCRAP_SPOTS: Array<[number, number]> = [
  [-31.6, 26.2],
  [-34, 26.4],
  [-31.8, 25.6],
  [32.4, 6.4],
  [33, 10],
  [19, -10],
  [19.5, 12],
  [-10.4, 8.8],
  [14.4, -17.0],
  [26.2, -32.4],
  [-12.6, 27.2],
  [11.2, 26.4],
  [-32.4, 16.4],
  [13.4, -12.6],
];

export const WEAPON_SPOTS: Array<[WeaponId, number, number, number]> = [
  ['bat', 19.2, 0.35, -14],
  ['pipe', -33, 0.35, 26.2],
  ['knife', 30, 0.35, 6.6],
  ['pistol', 30.4, 0.4, -32.2],
];

export const CASH_SPOTS: Array<[number, number, number]> = [
  [6.2, -8.2, 8],
  [-13.2, 18, 12],
  [17.2, -6.4, 6],
];

export const SKATE_SPOTS: Array<[number, number, string]> = [
  [28, -32.6, 'skate-court'],
  [18.6, 6.8, 'skate-alley'],
];

export const PLANTERS: Array<[number, number]> = [
  [-12.4, 8.4],
  [13.6, -8.4],
  [-6.4, 8.4],
  [13.6, -6.6],
  [-12.8, -8.4],
  [22.5, 6.4],
];

export const TREES: Array<[number, number, number]> = [
  [-12.6, -10.6, 1],
  [13.6, -10.2, 0.85],
  [-6.6, -6.6, 1.1],
  [24, 20, 0.9],
  [-34, 22, 1],
  [33, -22, 0.8],
  [22.4, 9.55, 1.05],
  [-34, -8, 0.95],
  [8.2, 26.2, 0.9],
  [-12.6, 26.4, 1],
];

export const DUMPSTERS: Array<{ x: number; z: number; open: boolean; spill: boolean }> = [
  { x: 19.3, z: -12.2, open: true, spill: true },
  { x: 19.1, z: 13.4, open: false, spill: true },
  { x: 18.8, z: 16.2, open: true, spill: false },
  { x: -12.6, z: 11.4, open: false, spill: true },
  { x: 28.6, z: 9.45, open: true, spill: true },
  { x: -37.2, z: 25.4, open: false, spill: false },
];

export const PIGEON_HOMES: Array<[number, number]> = [
  [-10.45, 10.55],
  [-10.05, 10.88],
  [-10.58, 10.98],
  [-9.82, 10.42],
  [-9.72, 11.08],
  [-10.22, 11.28],
];

export const BUILDING_BLOCKS: Array<[number, number, number, number, number, number]> = [
  [-22, -22, 16, 16, 11, 1],
  [-22, -8, 16, 8, 8, 2],
  [-8, -22, 8, 16, 9, 3],
  [26.2, -22, 10, 16, 12, 4],
  [26.2, -8, 10, 8, 7, 5],
  [8, -22, 8, 16, 10, 6],
  [-22, 22, 16, 16, 9, 7],
  [-22, 10, 16, 8, 8, 8],
  [-8, 22, 8, 16, 11, 9],
  [8, 14, 8, 10, 6, 10],
  [-36, -22, 10, 18, 8, 11],
  [-36, 8, 10, 14, 7, 12],
  [36, -8, 10, 18, 9, 13],
  [36, 18, 10, 14, 8, 14],
  [-8, 36, 10, 10, 7, 15],
  [14, 36, 12, 10, 8, 16],
];

function box(x: number, z: number, w: number, d: number, maxY: number, minY = 0): AABB {
  return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY, maxY };
}

function parkedCar(x: number, z: number): AABB[] {
  return [box(x, z, 3.2, 1.45, 0.8), box(x, z, 1.8, 1.35, 1.2)];
}

/** Outdoor solids used by the pure-data placement check. Runtime validation uses world.colliders. */
export function layoutSolids(): AABB[] {
  const solids: AABB[] = [
    { minX: 15.15, maxX: 15.65, minZ: -19, maxZ: -5.2, minY: 0, maxY: 2.2 },
    { minX: 15.15, maxX: 15.65, minZ: 5.2, maxZ: 19, minY: 0, maxY: 2.2 },
    box(18.5, -8, 1.1, 1.1, 1.1),
    box(18.7, -6.6, 0.8, 0.8, 0.8),
    box(18.6, 9, 1.3, 1.0, 1.4),
    box(28, -36.2, 0.28, 0.28, 3.2),
    box(22, -28, 0.3, 0.3, 2.8),
    box(34, -26, 0.25, 0.25, 2.2),
    box(-36, 36, 3.2, 1.6, 1.4),
    box(-28, 36, 2.4, 1.4, 1.0),
    box(-34, 28, 1.8, 1.8, 1.8),
    box(26.8, 7.35, 3.6, 1.6, 1.0),
    box(26.8, 7.35, 2.2, 1.5, 1.45),
    box(-6.2, 6.2, 0.4, 0.4, 0.8),
    box(8.4, -6.4, 1.8, 0.5, 0.48),
    box(-12, 6.4, 3.4, 1.5, 0.93),
    box(16.5, 4, 0.7, 0.7, 0.7),
    box(17.2, 4.5, 0.55, 0.55, 0.58),
    box(4.2, -2.4, 3.2, 0.42, 0.96),
    box(38.2, -20.2, 0.32, 6.2, 1.4),
    box(30.5, -20.5, 1.6, 1.6, 2.2),
    box(5.5, 9.5, 1.6, 1.1, 1.35),
    box(16.8, -4, 1.6, 1.1, 1.35),
    box(19.2, 6, 0.7, 0.7, 0.7),
    box(19.8, 6.5, 0.55, 0.55, 0.53),
    box(4.5, 8.2, 0.7, 0.45, 0.68),
    box(-11, 14, 0.7, 0.45, 0.68),
    box(24, -26, 0.22, 0.22, 2.6),
    box(36, -22, 0.22, 0.22, 2.6),
    box(-18, 24, 0.22, 0.22, 2.6),
    ...parkedCar(-8, 6.6),
    ...parkedCar(6, -6.5),
    ...parkedCar(36, -22),
    ...parkedCar(46, -16),
    ...parkedCar(-2, -34),
  ];
  for (let x = -46; x <= 46; x += 8) solids.push(box(x, -40, 0.45, 0.45, 8.4));
  const lamps: Array<[number, number]> = [
    [-8, -8],
    [8, -8],
    [-8, 8],
    [8, 8],
    [-24, 6],
    [24, -6],
    [0, 28],
    [-28, 28],
    [28, 28],
    [18, -18],
    [-18, 18],
    [0, -28],
  ];
  for (const [x, z] of lamps) solids.push(box(x, z, 0.14, 0.14, 5.2));
  for (const [x, z] of PLANTERS) {
    solids.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.4, maxZ: z + 0.4, minY: 0, maxY: 0.45 });
  }
  for (const [x, z] of TREES) {
    solids.push({ minX: x - 0.22, maxX: x + 0.22, minZ: z - 0.22, maxZ: z + 0.22, minY: 0, maxY: 2.4 });
  }
  for (const d of DUMPSTERS) {
    solids.push({ minX: d.x - 0.9, maxX: d.x + 0.9, minZ: d.z - 0.62, maxZ: d.z + 0.62, minY: 0, maxY: 1.2 });
  }
  return solids;
}

export function layoutBuildings(): AABB[] {
  const buildings: AABB[] = BUILDING_BLOCKS.map(([x, z, w, d, h]) => box(x, z, w, d, h));
  buildings.push({ minX: 12.2, maxX: 20.8, minZ: 19.8, maxZ: 27.2, minY: 0, maxY: 3.6 });
  buildings.push({ minX: -45.9, maxX: -38.5, minZ: 18.2, maxZ: 26.6, minY: 0, maxY: 3.6 });
  buildings.push({ minX: 38.4, maxX: 45.8, minZ: -32.4, maxZ: -24.0, minY: 0, maxY: 3.6 });
  buildings.push({ minX: 38.4, maxX: 45.8, minZ: 37.8, maxZ: 46.2, minY: 0, maxY: 3.6 });
  buildings.push(box(48, -42, 8, 10, 14));
  buildings.push(box(10, 10, 8, 8, 5.5));
  return buildings;
}
