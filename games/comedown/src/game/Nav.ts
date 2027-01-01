import { circleHitsAabb, type AABB } from './Collision';

export interface NavNeighbor {
  id: number;
  x: number;
  z: number;
  radius: number;
  state?: string;
}

interface ShopNav {
  homeX: number;
  homeZ: number;
  clerkAxis: 'x' | 'z';
  clerkSign: 1 | -1;
  clerkLimit: number;
  inside: (x: number, z: number) => boolean;
  behind: Array<{ x: number; z: number }>;
  customer: Array<{ x: number; z: number }>;
  counterMin: number;
  counterMax: number;
  doorIn: { x: number; z: number };
  doorOut: { x: number; z: number };
  doorAlign: { x: number; z: number };
}

const SHOPS: ShopNav[] = [
  {
    homeX: 16.5,
    homeZ: 25.85,
    clerkAxis: 'z',
    clerkSign: 1,
    clerkLimit: 25.42,
    inside: (x, z) => x > 12.4 && x < 20.6 && z > 20.05 && z < 26.95,
    behind: [
      { x: 13.55, z: 26.05 },
      { x: 19.45, z: 26.05 },
    ],
    customer: [
      { x: 13.55, z: 23.85 },
      { x: 19.45, z: 23.85 },
    ],
    counterMin: 14.8,
    counterMax: 18.2,
    doorIn: { x: 16.5, z: 20.7 },
    doorOut: { x: 16.5, z: 18.7 },
    doorAlign: { x: 16.5, z: 21.6 },
  },
  {
    homeX: -44.8,
    homeZ: 22.4,
    clerkAxis: 'x',
    clerkSign: -1,
    clerkLimit: -44.12,
    inside: (x, z) => x > -45.7 && x < -38.75 && z > 18.4 && z < 26.4,
    behind: [
      { x: -44.9, z: 19.55 },
      { x: -44.9, z: 25.25 },
    ],
    customer: [
      { x: -41.15, z: 19.55 },
      { x: -41.15, z: 25.25 },
    ],
    counterMin: 20.8,
    counterMax: 24.0,
    doorIn: { x: -39.35, z: 22.4 },
    doorOut: { x: -37.45, z: 22.4 },
    doorAlign: { x: -40.3, z: 22.4 },
  },
  {
    homeX: 44.8,
    homeZ: -28.2,
    clerkAxis: 'x',
    clerkSign: 1,
    clerkLimit: 44.02,
    inside: (x, z) => x > 38.75 && x < 45.55 && z > -32.15 && z < -24.25,
    behind: [
      { x: 44.9, z: -30.95 },
      { x: 44.9, z: -25.45 },
    ],
    customer: [
      { x: 41.15, z: -30.95 },
      { x: 41.15, z: -25.35 },
    ],
    counterMin: -29.8,
    counterMax: -26.6,
    doorIn: { x: 39.35, z: -28.2 },
    doorOut: { x: 37.35, z: -28.2 },
    doorAlign: { x: 40.35, z: -28.2 },
  },
  {
    homeX: 44.8,
    homeZ: 42.0,
    clerkAxis: 'x',
    clerkSign: 1,
    clerkLimit: 44.02,
    inside: (x, z) => x > 38.75 && x < 45.55 && z > 37.85 && z < 46.15,
    behind: [
      { x: 44.9, z: 39.05 },
      { x: 44.9, z: 44.75 },
    ],
    customer: [
      { x: 41.15, z: 38.95 },
      { x: 41.15, z: 44.75 },
    ],
    counterMin: 40.4,
    counterMax: 43.6,
    doorIn: { x: 39.35, z: 42.0 },
    doorOut: { x: 37.35, z: 42.0 },
    doorAlign: { x: 40.35, z: 42.0 },
  },
];

interface SteerCache {
  goalX: number;
  goalZ: number;
  x: number;
  z: number;
  wayX: number;
  wayZ: number;
  age: number;
}

const steerCache = new Map<number, SteerCache>();

let navSlabMin = 0;
let navSlabMax = 1;

function blocksNpc(box: AABB, feetY: number, height = 1.6): boolean {
  const top = box.maxY ?? 8;
  const bottom = box.minY ?? 0;
  if (feetY >= top - 0.04) return false;
  if (feetY + height <= bottom + 0.02) return false;
  if (top - feetY <= 0.22 && feetY >= bottom - 0.12) return false;
  return true;
}

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function clipSlab(origin: number, dir: number, min: number, max: number): boolean {
  if (Math.abs(dir) < 1e-8) {
    navSlabMin = 0;
    navSlabMax = 1;
    return origin >= min && origin <= max;
  }
  let t1 = (min - origin) / dir;
  let t2 = (max - origin) / dir;
  if (t1 > t2) {
    const tmp = t1;
    t1 = t2;
    t2 = tmp;
  }
  navSlabMin = t1;
  navSlabMax = t2;
  return true;
}

function segmentHitT(x0: number, z0: number, x1: number, z1: number, box: AABB, pad: number): number {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;
  if (Math.max(x0, x1) < minX || Math.min(x0, x1) > maxX || Math.max(z0, z1) < minZ || Math.min(z0, z1) > maxZ) {
    return -1;
  }
  let tmin = 0;
  let tmax = 1;
  const dx = x1 - x0;
  const dz = z1 - z0;
  if (!clipSlab(x0, dx, minX, maxX)) return -1;
  tmin = Math.max(tmin, navSlabMin);
  tmax = Math.min(tmax, navSlabMax);
  if (tmin > tmax) return -1;
  if (!clipSlab(z0, dz, minZ, maxZ)) return -1;
  tmin = Math.max(tmin, navSlabMin);
  tmax = Math.min(tmax, navSlabMax);
  if (tmin > tmax || tmax < 0 || tmin > 1) return -1;
  return tmin;
}

export function pointBlocked(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[],
  feetY = 0,
): boolean {
  for (const box of colliders) {
    if (!blocksNpc(box, feetY)) continue;
    if (circleHitsAabb(x, z, radius, box)) return true;
  }
  return false;
}

export function pathClear(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius: number,
  colliders: AABB[],
  feetY = 0,
): boolean {
  const pad = radius + 0.04;
  for (const box of colliders) {
    if (!blocksNpc(box, feetY)) continue;
    if (segmentHitT(x0, z0, x1, z1, box, pad) >= 0) return false;
  }
  return true;
}

function firstBlocker(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius: number,
  colliders: AABB[],
  feetY: number,
): AABB | null {
  let best: AABB | null = null;
  let bestT = Infinity;
  const pad = radius + 0.04;
  for (const box of colliders) {
    if (!blocksNpc(box, feetY)) continue;
    const t = segmentHitT(x0, z0, x1, z1, box, pad);
    if (t < 0 || t >= bestT) continue;
    bestT = t;
    best = box;
  }
  return best;
}

function shopForHome(homeX: number, homeZ: number): ShopNav | null {
  for (const shop of SHOPS) {
    if (Math.hypot(shop.homeX - homeX, shop.homeZ - homeZ) < 0.35) return shop;
  }
  return null;
}

function shopForRoute(x: number, z: number, goalX: number, goalZ: number, homeX: number, homeZ: number): ShopNav | null {
  for (const shop of SHOPS) {
    if (shop.inside(x, z)) return shop;
  }
  for (const shop of SHOPS) {
    if (shop.inside(goalX, goalZ)) return shop;
  }
  const home = shopForHome(homeX, homeZ);
  if (home && dist(goalX, goalZ, homeX, homeZ) < 8 && dist(x, z, home.homeX, home.homeZ) < 22) return home;
  return null;
}

function onClerkSide(shop: ShopNav, x: number, z: number): boolean {
  if (!shop.inside(x, z)) return false;
  const v = shop.clerkAxis === 'x' ? x : z;
  return shop.clerkSign > 0 ? v >= shop.clerkLimit : v <= shop.clerkLimit;
}

function nearestPair(shop: ShopNav, x: number, z: number): { behind: { x: number; z: number }; customer: { x: number; z: number } } {
  let end = 0;
  let best = Infinity;
  for (let i = 0; i < shop.behind.length; i++) {
    const p = shop.behind[i]!;
    const d = dist(x, z, p.x, p.z);
    if (d < best) {
      best = d;
      end = i;
    }
  }
  return { behind: shop.behind[end]!, customer: shop.customer[end]! };
}

function shopWaypoint(
  homeX: number,
  homeZ: number,
  x: number,
  z: number,
  goalX: number,
  goalZ: number,
  radius: number,
  colliders: AABB[],
  feetY: number,
): { x: number; z: number } | null {
  const shop = shopForRoute(x, z, goalX, goalZ, homeX, homeZ);
  if (!shop) return null;

  const clerk = shopForHome(homeX, homeZ) === shop;
  const clerkHere = clerk && onClerkSide(shop, x, z);
  const clerkGoal = clerk && onClerkSide(shop, goalX, goalZ);
  const { behind, customer } = nearestPair(shop, x, z);

  if (clerkHere && !clerkGoal) {
    const along = shop.clerkAxis === 'x' ? z : x;
    const inGap = along < shop.counterMin - 0.18 || along > shop.counterMax + 0.18;
    if (!inGap && dist(x, z, behind.x, behind.z) > 0.55) return behind;
    return customer;
  }

  const insideHere = shop.inside(x, z);
  const insideGoal = shop.inside(goalX, goalZ);

  if (clerk && !clerkHere && clerkGoal && insideHere) {
    if (dist(x, z, customer.x, customer.z) > 0.55 && !pathClear(x, z, behind.x, behind.z, radius, colliders, feetY)) {
      return customer;
    }
    return behind;
  }

  if (insideHere && !insideGoal) {
    if (pathClear(x, z, shop.doorOut.x, shop.doorOut.z, radius, colliders, feetY)) return shop.doorOut;
    const aligned =
      shop.clerkAxis === 'x' ? Math.abs(z - shop.doorIn.z) < 0.28 : Math.abs(x - shop.doorIn.x) < 0.28;
    if (!aligned) return shop.doorAlign;
    return shop.doorIn;
  }
  if (!insideHere && insideGoal) {
    if (pathClear(x, z, shop.doorIn.x, shop.doorIn.z, radius, colliders, feetY) || dist(x, z, shop.doorOut.x, shop.doorOut.z) < 0.9) {
      return shop.doorIn;
    }
    return shop.doorOut;
  }
  return null;
}

function cornerWaypoints(box: AABB, radius: number): Array<{ x: number; z: number }> {
  const pad = radius + 0.38;
  return [
    { x: box.minX - pad, z: box.minZ - pad },
    { x: box.minX - pad, z: box.maxZ + pad },
    { x: box.maxX + pad, z: box.minZ - pad },
    { x: box.maxX + pad, z: box.maxZ + pad },
  ];
}

function pickCorner(
  x: number,
  z: number,
  goalX: number,
  goalZ: number,
  radius: number,
  box: AABB,
  colliders: AABB[],
  bounds: { min: number; max: number },
  feetY: number,
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestScore = Infinity;
  for (const corner of cornerWaypoints(box, radius)) {
    if (corner.x < bounds.min + radius || corner.x > bounds.max - radius) continue;
    if (corner.z < bounds.min + radius || corner.z > bounds.max - radius) continue;
    if (dist(x, z, corner.x, corner.z) < radius * 0.75) continue;
    if (pointBlocked(corner.x, corner.z, radius + 0.02, colliders, feetY)) continue;
    const reach = pathClear(x, z, corner.x, corner.z, radius, colliders, feetY) ? 0 : 2.4;
    const onward = pathClear(corner.x, corner.z, goalX, goalZ, radius, colliders, feetY) ? 0 : 8;
    const score = dist(x, z, corner.x, corner.z) + dist(corner.x, corner.z, goalX, goalZ) + reach + onward;
    if (score < bestScore) {
      bestScore = score;
      best = corner;
    }
  }
  return best;
}

function localAvoid(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  radius: number,
  colliders: AABB[],
  feetY: number,
  side: number,
): { x: number; z: number } {
  const look = 1.15;
  const angles = [0, 0.45 * side, -0.45 * side, 0.9 * side, -0.9 * side, 1.35 * side, -1.35 * side, 1.8 * side, -1.8 * side];
  for (const angle of angles) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const nx = dirX * c - dirZ * s;
    const nz = dirX * s + dirZ * c;
    const tx = x + nx * look;
    const tz = z + nz * look;
    if (pathClear(x, z, tx, tz, radius, colliders, feetY)) return { x: nx, z: nz };
  }
  return { x: -dirZ * side, z: dirX * side };
}

function nearDoorway(x: number, z: number): boolean {
  for (const shop of SHOPS) {
    if (dist(x, z, shop.doorIn.x, shop.doorIn.z) < 2.2 || dist(x, z, shop.doorOut.x, shop.doorOut.z) < 2.2) return true;
  }
  return false;
}

function separateSteer(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  radius: number,
  id: number,
  neighbors: NavNeighbor[],
): { x: number; z: number } {
  let sx = dirX;
  let sz = dirZ;
  const weight = nearDoorway(x, z) ? 0.28 : 1.15;
  for (const other of neighbors) {
    if (other.id === id || other.state === 'down') continue;
    const dx = x - other.x;
    const dz = z - other.z;
    const d = Math.hypot(dx, dz);
    const min = radius + other.radius + 0.18;
    if (d <= 0.001 || d >= min + 0.85) continue;
    const push = (min + 0.85 - d) / (min + 0.85);
    sx += (dx / d) * push * weight;
    sz += (dz / d) * push * weight;
  }
  const len = Math.hypot(sx, sz) || 1;
  return { x: sx / len, z: sz / len };
}

export function steerTarget(opts: {
  id: number;
  x: number;
  z: number;
  y: number;
  radius: number;
  homeX: number;
  homeZ: number;
  goalX: number;
  goalZ: number;
  leavingPost: boolean;
  side: number;
  colliders: AABB[];
  bounds: { min: number; max: number };
  neighbors: NavNeighbor[];
}): { x: number; z: number } {
  const { x, z, radius, colliders, bounds, y } = opts;
  let goalX = opts.goalX;
  let goalZ = opts.goalZ;

  const cached = steerCache.get(opts.id);
  let usedCache = false;
  if (cached) {
    cached.age += 1;
    const goalMoved = dist(cached.goalX, cached.goalZ, opts.goalX, opts.goalZ) > 0.4;
    const selfMoved = dist(cached.x, cached.z, x, z) > 0.5;
    if (
      !goalMoved &&
      cached.age < 7 &&
      dist(x, z, cached.wayX, cached.wayZ) > 0.35 &&
      pathClear(x, z, cached.wayX, cached.wayZ, radius, colliders, y)
    ) {
      goalX = cached.wayX;
      goalZ = cached.wayZ;
      usedCache = true;
    } else if (selfMoved) {
      cached.age = 99;
    }
  }

  if (!usedCache) {
    const shop = shopWaypoint(opts.homeX, opts.homeZ, x, z, goalX, goalZ, radius, colliders, y);
    if (shop) {
      goalX = shop.x;
      goalZ = shop.z;
    }
    if (!pathClear(x, z, goalX, goalZ, radius, colliders, y)) {
      const blocker = firstBlocker(x, z, goalX, goalZ, radius, colliders, y);
      if (blocker) {
        const corner = pickCorner(x, z, goalX, goalZ, radius, blocker, colliders, bounds, y);
        if (corner) {
          goalX = corner.x;
          goalZ = corner.z;
        }
      }
    }
    steerCache.set(opts.id, {
      goalX: opts.goalX,
      goalZ: opts.goalZ,
      x,
      z,
      wayX: goalX,
      wayZ: goalZ,
      age: 0,
    });
  }

  let dx = goalX - x;
  let dz = goalZ - z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return { x: goalX, z: goalZ };
  dx /= len;
  dz /= len;

  const spaced = separateSteer(x, z, dx, dz, radius, opts.id, opts.neighbors);
  const spacedClear = pathClear(x, z, x + spaced.x * 1.15, z + spaced.z * 1.15, radius, colliders, y);
  const steered = spacedClear ? spaced : { x: dx, z: dz };
  const goalClear = pathClear(x, z, goalX, goalZ, radius, colliders, y);
  const avoided =
    goalClear && spacedClear ? steered : localAvoid(x, z, steered.x, steered.z, radius, colliders, y, opts.side);
  const step = Math.min(len, 1.35);
  return { x: x + avoided.x * step, z: z + avoided.z * step };
}
