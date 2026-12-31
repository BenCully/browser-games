export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export function circleHitsAabb(x: number, z: number, r: number, box: AABB): boolean {
  const cx = Math.max(box.minX, Math.min(x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

const resolved = { x: 0, z: 0 };

export function resolveCircleAabb(
  x: number,
  z: number,
  r: number,
  box: AABB,
): { x: number; z: number } {
  const cx = Math.max(box.minX, Math.min(x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
  let dx = x - cx;
  let dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) {
    resolved.x = x;
    resolved.z = z;
    return resolved;
  }
  if (d2 < 1e-8) {
    const left = x - box.minX;
    const right = box.maxX - x;
    const top = z - box.minZ;
    const bot = box.maxZ - z;
    const m = Math.min(left, right, top, bot);
    if (m === left) {
      resolved.x = box.minX - r;
      resolved.z = z;
    } else if (m === right) {
      resolved.x = box.maxX + r;
      resolved.z = z;
    } else if (m === top) {
      resolved.x = x;
      resolved.z = box.minZ - r;
    } else {
      resolved.x = x;
      resolved.z = box.maxZ + r;
    }
    return resolved;
  }
  const d = Math.sqrt(d2);
  const push = (r - d) / d;
  resolved.x = x + dx * push;
  resolved.z = z + dz * push;
  return resolved;
}

export function resolveWorld(
  x: number,
  z: number,
  r: number,
  colliders: AABB[],
  bounds: { min: number; max: number },
): { x: number; z: number } {
  return resolveCapsule(x, z, 0, r, 1.7, colliders, bounds, 0.05);
}

export const PLAYER_STEP = 0.45;

export function supportHeight(
  x: number,
  z: number,
  r: number,
  colliders: AABB[],
  feetY: number,
  maxStep = PLAYER_STEP,
): number {
  let ground = 0;
  for (const box of colliders) {
    const top = box.maxY ?? 0;
    if (top <= ground || top > feetY + maxStep) continue;
    if (x + r < box.minX || x - r > box.maxX || z + r < box.minZ || z - r > box.maxZ) continue;
    if (!circleHitsAabb(x, z, r, box)) continue;
    ground = top;
  }
  return ground;
}

export function resolveCapsule(
  x: number,
  z: number,
  feetY: number,
  r: number,
  height: number,
  colliders: AABB[],
  bounds: { min: number; max: number },
  step: number,
): { x: number; z: number } {
  let px = Math.max(bounds.min + r, Math.min(bounds.max - r, x));
  let pz = Math.max(bounds.min + r, Math.min(bounds.max - r, z));
  const head = feetY + height;
  for (let i = 0; i < 4; i++) {
    for (const box of colliders) {
      if (px + r < box.minX || px - r > box.maxX || pz + r < box.minZ || pz - r > box.maxZ) continue;
      const top = box.maxY ?? 8;
      const bottom = box.minY ?? 0;
      if (feetY >= top - 0.04) continue;
      if (head <= bottom + 0.02) continue;
      if (top - feetY <= step && feetY >= bottom - 0.12) continue;
      const n = resolveCircleAabb(px, pz, r, box);
      px = n.x;
      pz = n.z;
    }
  }
  px = Math.max(bounds.min + r, Math.min(bounds.max - r, px));
  pz = Math.max(bounds.min + r, Math.min(bounds.max - r, pz));
  return { x: px, z: pz };
}

export function cameraInside(x: number, y: number, z: number, colliders: AABB[]): boolean {
  for (const box of colliders) {
    const pad = 0.12;
    if (x <= box.minX - pad || x >= box.maxX + pad) continue;
    if (z <= box.minZ - pad || z >= box.maxZ + pad) continue;
    if (y <= (box.minY ?? 0) - 0.04 || y >= (box.maxY ?? 8) + 0.08) continue;
    return true;
  }
  return false;
}

/** Sphere-cast along a camera boom. Returns the clear fraction, 0..1. */
export function cameraSphere(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  radius: number,
  colliders: AABB[],
): number {
  let best = 1;
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = fromX + (toX - fromX) * t;
    const y = fromY + (toY - fromY) * t;
    const z = fromZ + (toZ - fromZ) * t;
    for (const box of colliders) {
      const minY = (box.minY ?? 0) - radius;
      const maxY = (box.maxY ?? 8) + radius;
      if (y < minY || y > maxY) continue;
      const cx = Math.max(box.minX, Math.min(x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) {
        best = Math.min(best, Math.max(0, t - 1 / steps));
        return best;
      }
    }
  }
  const line = cameraBlocked(fromX, fromY, fromZ, toX, toY, toZ, colliders);
  return Math.min(best, line);
}

export function cameraBlocked(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  colliders: AABB[],
): number {
  let best = 1;
  const minX = Math.min(fromX, toX);
  const maxX = Math.max(fromX, toX);
  const minZ = Math.min(fromZ, toZ);
  const maxZ = Math.max(fromZ, toZ);
  for (const box of colliders) {
    const pad = 0.16;
    if (maxX < box.minX - pad || minX > box.maxX + pad || maxZ < box.minZ - pad || minZ > box.maxZ + pad) continue;
    const hit = segmentAabb(
      fromX,
      fromY,
      fromZ,
      toX,
      toY,
      toZ,
      box.minX - pad,
      box.minY ?? 0,
      box.minZ - pad,
      box.maxX + pad,
      (box.maxY ?? 8) + 0.06,
      box.maxZ + pad,
    );
    if (hit !== null && hit < best) best = hit;
  }
  return best;
}

function segmentAabb(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  if (!clipSlab(ax, dx, minX, maxX)) return null;
  tmin = Math.max(tmin, slabMin);
  tmax = Math.min(tmax, slabMax);
  if (tmin > tmax) return null;
  if (!clipSlab(ay, dy, minY, maxY)) return null;
  tmin = Math.max(tmin, slabMin);
  tmax = Math.min(tmax, slabMax);
  if (tmin > tmax) return null;
  if (!clipSlab(az, dz, minZ, maxZ)) return null;
  tmin = Math.max(tmin, slabMin);
  tmax = Math.min(tmax, slabMax);
  if (tmin > tmax) return null;
  return tmin;
}

let slabMin = 0;
let slabMax = 1;

function clipSlab(origin: number, dir: number, min: number, max: number): boolean {
  if (Math.abs(dir) < 1e-8) {
    slabMin = 0;
    slabMax = 1;
    return origin >= min && origin <= max;
  }
  let t1 = (min - origin) / dir;
  let t2 = (max - origin) / dir;
  if (t1 > t2) {
    const tmp = t1;
    t1 = t2;
    t2 = tmp;
  }
  slabMin = t1;
  slabMax = t2;
  return true;
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}
