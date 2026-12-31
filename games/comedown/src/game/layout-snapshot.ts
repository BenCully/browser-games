import {
  CASH_SPOTS,
  DUMPSTERS,
  NPC_SPAWNS,
  PIGEON_HOMES,
  PLANTERS,
  PLAYER_SPAWN,
  SCRAP_SPOTS,
  SKATE_SPOTS,
  STASH_SPOT,
  TREES,
  WEAPON_SPOTS,
  layoutBuildings,
  layoutSolids,
} from './layout';
import { ROADS, type PlacementPoint, type PlacementSnapshot } from './placement';

const INDOOR_ROLES = new Set(['gun_clerk', 'bodega_clerk', 'trap_dealer', 'barber']);

const INTERIORS = [
  { minX: 12.2, maxX: 20.8, minZ: 19.8, maxZ: 27.2 },
  { minX: -45.9, maxX: -38.5, minZ: 18.2, maxZ: 26.6 },
  { minX: 38.4, maxX: 45.8, minZ: -32.4, maxZ: -24.0 },
  { minX: 38.4, maxX: 45.8, minZ: 37.8, maxZ: 46.2 },
];

const DOORS = [
  { x: 16.5, z: 20.0, r: 1.6 },
  { x: -38.7, z: 22.4, r: 1.7 },
  { x: 38.6, z: -28.2, r: 1.7 },
  { x: 38.6, z: 42.0, r: 1.7 },
];

/** Static placement snapshot for the no-browser CI check. */
export function layoutPlacementSnapshot(): PlacementSnapshot {
  const points: PlacementPoint[] = [
    { id: 'player', kind: 'spawn', x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z, r: 0.38 },
  ];
  for (const npc of NPC_SPAWNS) {
    points.push({
      id: npc.name,
      kind: 'npc-home',
      x: npc.x,
      z: npc.z,
      r: 0.4,
      indoor: INDOOR_ROLES.has(npc.role),
    });
  }
  SCRAP_SPOTS.forEach(([x, z], i) => {
    points.push({ id: `scrap-${i}`, kind: 'prop-scrap', x, z, r: 0.28 });
  });
  for (const [id, x, , z] of WEAPON_SPOTS) {
    points.push({ id: `wep-${id}`, kind: 'prop-weapon', x, z, r: 0.28 });
  }
  CASH_SPOTS.forEach(([x, z], i) => {
    points.push({ id: `cash-${i}`, kind: 'prop-cash', x, z, r: 0.28 });
  });
  for (const [x, z, id] of SKATE_SPOTS) {
    points.push({ id, kind: 'prop-skate', x, z, r: 0.45 });
  }
  points.push({ id: 'stash', kind: 'prop-stash', x: STASH_SPOT.x, z: STASH_SPOT.z, r: 0.45 });
  PLANTERS.forEach(([x, z], i) => {
    points.push({ id: `planter-${i + 1}`, kind: 'prop-planter', x, z, r: 0.7 });
  });
  TREES.forEach(([x, z], i) => {
    points.push({ id: `tree-${i + 1}`, kind: 'prop-tree', x, z, r: 0.35 });
  });
  DUMPSTERS.forEach((d, i) => {
    points.push({ id: `dumpster-${i + 1}`, kind: 'prop-dumpster', x: d.x, z: d.z, r: 0.95 });
  });
  PIGEON_HOMES.forEach(([x, z], i) => {
    points.push({ id: `pigeon-${i}`, kind: 'prop-pigeon', x, z, r: 0.16 });
  });
  return {
    buildings: layoutBuildings(),
    roads: ROADS,
    doors: DOORS,
    interiors: INTERIORS,
    colliders: [...layoutBuildings(), ...layoutSolids()],
    points,
    alleyVines: 16,
    alleyVineGap: 0.08,
    foliageFrontOnly: 0,
  };
}
