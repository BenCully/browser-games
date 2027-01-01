import { circleHitsAabb, type AABB } from './Collision';

export interface NavNeighbor {
  id: number;
  x: number;
  z: number;
  radius: number;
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

function clipSlab(origin: number, dir: number, min: number, max: number): { ok: boolean; tmin: number; tmax: number } {
  if (Math.abs(dir) < 1e-8) return { ok: origin >= min && origin <= max, tmin: 0, tmax: 1 };
  let t1 = (min - origin) / dir;
  let t2 = (max - origin) / dir;
  if (t1 > t2) {
    const tmp = t1;
    t1 = t2;
    t2 = tmp;
  }
  return { ok: true, tmin: t1, tmax: t2 };
}

function segmentHitsBox(x0: number, z0: number, x1: number, z1: number, box: AABB, pad: number): boolean {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;
  let tmin = 0;
  let tmax = 1;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const sx = clipSlab(x0, dx, minX, maxX);
  if (!sx.ok) return false;
  tmin = Math.max(tmin, sx.tmin);
  tmax = Math.min(tmax, sx.tmax);
  if (tmin > tmax) return false;
  const sz = clipSlab(z0, dz, minZ, maxZ);
  if (!sz.ok) return false;
  tmin = Math.max(tmin, sz.tmin);
  tmax = Math.min(tmax, sz.tmax);
  return tmin <= tmax && tmax >= 0 && tmin <= 1;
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
    if (segmentHitsBox(x0, z0, x1, z1, box, pad)) return false;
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
  let bestD = Infinity;
  const pad = radius + 0.04;
  for (const box of colliders) {
    if (!blocksNpc(box, feetY)) continue;
    if (!segmentHitsBox(x0, z0, x1, z1, box, pad)) continue;
    const cx = (box.minX + box.maxX) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    const d = dist(x0, z0, cx, cz);
    if (d < bestD) {
      bestD = d;
      best = box;
    }
  }
  return best;
}

function shopForHome(homeX: number, homeZ: number): ShopNav | null {
  for (const shop of SHOPS) {
    if (Math.hypot(shop.homeX - homeX, shop.homeZ - homeZ) < 0.35) return shop;
  }
  return null;
}

function onClerkSide(shop: ShopNav, x: number, z: number): boolean {
  const v = shop.clerkAxis === 'x' ? x : z;
  return shop.clerkSign > 0 ? v >= shop.clerkLimit : v <= shop.clerkLimit;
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
  leavingPost: boolean,
): { x: number; z: number } | null {
  const shop = shopForHome(homeX, homeZ);
  if (!shop || !leavingPost) return null;

  const clerkHere = onClerkSide(shop, x, z);
  const clerkGoal = onClerkSide(shop, goalX, goalZ);
  if (clerkHere && !clerkGoal) {
    const along = shop.clerkAxis === 'x' ? z : x;
    const inGap = along < shop.counterMin - 0.18 || along > shop.counterMax + 0.18;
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
    const behind = shop.behind[end]!;
    const customer = shop.customer[end]!;
    if (!inGap && dist(x, z, behind.x, behind.z) > 0.55) return behind;
    if (dist(x, z, customer.x, customer.z) > 0.42) return customer;
    return customer;
  }

  const insideHere = shop.inside(x, z);
  const insideGoal = shop.inside(goalX, goalZ);
  if (insideHere && !insideGoal) {
    if (pathClear(x, z, shop.doorOut.x, shop.doorOut.z, radius, colliders, feetY)) return shop.doorOut;
    const aligned =
      shop.clerkAxis === 'x' ? Math.abs(z - shop.doorIn.z) < 0.28 : Math.abs(x - shop.doorIn.x) < 0.28;
    if (!aligned) return shop.doorAlign;
    return shop.doorIn;
  }
  if (!insideHere && insideGoal) {
    if (dist(x, z, shop.doorOut.x, shop.doorOut.z) > 0.55) return shop.doorOut;
    return shop.doorIn;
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
    if (pointBlocked(corner.x, corner.z, radius * 0.8, colliders, feetY)) continue;
    const reach = pathClear(x, z, corner.x, corner.z, radius, colliders, feetY) ? 0 : 2.4;
    const score = dist(x, z, corner.x, corner.z) + dist(corner.x, corner.z, goalX, goalZ) + reach;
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
  for (const other of neighbors) {
    if (other.id === id) continue;
    const dx = x - other.x;
    const dz = z - other.z;
    const d = Math.hypot(dx, dz);
    const min = radius + other.radius + 0.18;
    if (d <= 0.001 || d >= min + 0.85) continue;
    const push = (min + 0.85 - d) / (min + 0.85);
    sx += (dx / d) * push * 1.15;
    sz += (dz / d) * push * 1.15;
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

  const shop = shopWaypoint(
    opts.homeX,
    opts.homeZ,
    x,
    z,
    goalX,
    goalZ,
    radius,
    colliders,
    y,
    opts.leavingPost,
  );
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

  let dx = goalX - x;
  let dz = goalZ - z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return { x: goalX, z: goalZ };
  dx /= len;
  dz /= len;
  const avoided = pathClear(x, z, goalX, goalZ, radius, colliders, y)
    ? { x: dx, z: dz }
    : localAvoid(x, z, dx, dz, radius, colliders, y, opts.side);
  const spaced = separateSteer(x, z, avoided.x, avoided.z, radius, opts.id, opts.neighbors);
  const step = Math.min(len, 1.35);
  return { x: x + spaced.x * step, z: z + spaced.z * step };
}
