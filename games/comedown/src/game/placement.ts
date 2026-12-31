import { circleHitsAabb, type AABB } from './Collision';

export const ROADS: AABB[] = [
  { minX: -50, maxX: 50, minZ: -5.15, maxZ: 5.15 },
  { minX: -5.15, maxX: 5.15, minZ: -50, maxZ: 50 },
  { minX: -50, maxX: 50, minZ: 27.85, maxZ: 36.15 },
];

export interface DoorSpot {
  x: number;
  z: number;
  r: number;
}

export interface InteriorSpot {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface PlacementPoint {
  id: string;
  kind: string;
  x: number;
  z: number;
  r: number;
  indoor?: boolean;
  doorway?: boolean;
}

export interface PlacementSnapshot {
  buildings: AABB[];
  roads: AABB[];
  doors: DoorSpot[];
  interiors: InteriorSpot[];
  colliders: AABB[];
  points: PlacementPoint[];
  alleyVines: number;
  alleyVineGap: number;
  foliageFrontOnly: number;
}

export function inInterior(x: number, z: number, interiors: InteriorSpot[], pad = 0): boolean {
  return interiors.some(
    (room) => x > room.minX - pad && x < room.maxX + pad && z > room.minZ - pad && z < room.maxZ + pad,
  );
}

/** Scrapyard dirt sits on the south-road paint; placement treats the yard as a lot. */
const SCRAPYARD = { minX: -40.5, maxX: -23.5, minZ: 24.2, maxZ: 40.5 };

export function overlapsRoad(x: number, z: number, r: number, roads: AABB[] = ROADS): boolean {
  if (x > SCRAPYARD.minX && x < SCRAPYARD.maxX && z > SCRAPYARD.minZ && z < SCRAPYARD.maxZ) return false;
  return roads.some((road) => circleHitsAabb(x, z, r, road));
}

export function overlapsDoor(x: number, z: number, r: number, doors: DoorSpot[]): boolean {
  return doors.some((door) => Math.hypot(x - door.x, z - door.z) < door.r + r);
}

export function overlapsBuilding(x: number, z: number, r: number, buildings: AABB[]): boolean {
  return buildings.some((box) => circleHitsAabb(x, z, r, box));
}

const HOP_HEIGHT = 0.28;

function ownsCollider(point: PlacementPoint, box: AABB): boolean {
  if (point.kind !== 'prop-planter' && point.kind !== 'prop-tree' && point.kind !== 'prop-dumpster') return false;
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const span = Math.max(box.maxX - box.minX, box.maxZ - box.minZ);
  return span < 3 && Math.hypot(point.x - cx, point.z - cz) < 0.12;
}

export function overlapsCollider(point: PlacementPoint, colliders: AABB[]): AABB | null {
  for (const box of colliders) {
    if ((box.maxY ?? 8) <= HOP_HEIGHT) continue;
    if (ownsCollider(point, box)) continue;
    if (circleHitsAabb(point.x, point.z, point.r, box)) return box;
  }
  return null;
}

export function validatePlacement(snapshot: PlacementSnapshot): string[] {
  const errors: string[] = [];
  if (snapshot.alleyVines < 8) {
    errors.push(`alley fence vines: expected at least 8, found ${snapshot.alleyVines}`);
  }
  if (snapshot.alleyVineGap > 0.16) {
    errors.push(`alley fence vines float ${snapshot.alleyVineGap.toFixed(2)}m off the chain-link`);
  }
  if (snapshot.foliageFrontOnly > 0) {
    errors.push(`foliage planes: ${snapshot.foliageFrontOnly} instanced plane meshes are FrontSide`);
  }
  const count = (kind: string) => snapshot.points.filter((point) => point.kind === kind).length;
  if (count('prop-planter') < 6) errors.push(`planters: expected 6 placed, found ${count('prop-planter')}`);
  if (count('prop-tree') < 10) errors.push(`trees: expected 10 placed, found ${count('prop-tree')}`);
  if (count('prop-dumpster') < 6) errors.push(`dumpsters: expected 6 placed, found ${count('prop-dumpster')}`);
  if (count('prop-pigeon') < 6) errors.push(`pigeons: expected 6 placed, found ${count('prop-pigeon')}`);
  if (!snapshot.colliders.length) errors.push('placement snapshot is missing world colliders');

  for (const point of snapshot.points) {
    const indoorOk = !!point.indoor && inInterior(point.x, point.z, snapshot.interiors, 0.2);
    if (indoorOk) continue;
    if (inInterior(point.x, point.z, snapshot.interiors, 0.05) && !point.indoor) {
      errors.push(`${point.kind} ${point.id} sits inside a shop interior at (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`);
    }
    if (!point.doorway && overlapsBuilding(point.x, point.z, point.r, snapshot.buildings)) {
      errors.push(`${point.kind} ${point.id} overlaps a building at (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`);
    }
    if (!point.doorway && overlapsRoad(point.x, point.z, point.r, snapshot.roads)) {
      errors.push(`${point.kind} ${point.id} overlaps a road at (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`);
    }
    if (!point.doorway && overlapsDoor(point.x, point.z, point.r, snapshot.doors)) {
      errors.push(`${point.kind} ${point.id} overlaps a door at (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`);
    }
    const hit = overlapsCollider(point, snapshot.colliders);
    if (hit) {
      errors.push(
        `${point.kind} ${point.id} overlaps a solid collider at (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`,
      );
    }
  }

  for (let i = 0; i < snapshot.points.length; i++) {
    const a = snapshot.points[i]!;
    if (a.indoor || a.doorway) continue;
    for (let j = i + 1; j < snapshot.points.length; j++) {
      const b = snapshot.points[j]!;
      if (b.indoor || b.doorway) continue;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      if (dist < a.r + b.r - 0.02) {
        errors.push(
          `${a.kind} ${a.id} overlaps ${b.kind} ${b.id} at (${a.x.toFixed(2)}, ${a.z.toFixed(2)}) / (${b.x.toFixed(2)}, ${b.z.toFixed(2)})`,
        );
      }
    }
  }
  return errors;
}
