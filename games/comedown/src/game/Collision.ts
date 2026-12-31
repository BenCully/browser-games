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
  if (d2 >= r * r) return { x, z };
  if (d2 < 1e-8) {
    const left = x - box.minX;
    const right = box.maxX - x;
    const top = z - box.minZ;
    const bot = box.maxZ - z;
    const m = Math.min(left, right, top, bot);
    if (m === left) return { x: box.minX - r, z };
    if (m === right) return { x: box.maxX + r, z };
    if (m === top) return { x, z: box.minZ - r };
    return { x, z: box.maxZ + r };
  }
  const d = Math.sqrt(d2);
  const push = (r - d) / d;
  return { x: x + dx * push, z: z + dz * push };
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

export function supportHeight(x: number, z: number, r: number, colliders: AABB[], feetY: number): number {
  let ground = 0;
  for (const box of colliders) {
    const top = box.maxY ?? 0;
    if (top <= ground || top > feetY + 0.55) continue;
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
  for (const box of colliders) {
    const pad = 0.16;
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
  const slabs: Array<[number, number, number, number]> = [
    [ax, dx, minX, maxX],
    [ay, dy, minY, maxY],
    [az, dz, minZ, maxZ],
  ];
  for (const [origin, dir, min, max] of slabs) {
    if (Math.abs(dir) < 1e-8) {
      if (origin < min || origin > max) return null;
      continue;
    }
    let t1 = (min - origin) / dir;
    let t2 = (max - origin) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}
