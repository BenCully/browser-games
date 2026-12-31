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
  let px = Math.max(bounds.min + r, Math.min(bounds.max - r, x));
  let pz = Math.max(bounds.min + r, Math.min(bounds.max - r, z));
  for (let i = 0; i < 4; i++) {
    for (const box of colliders) {
      const n = resolveCircleAabb(px, pz, r, box);
      px = n.x;
      pz = n.z;
    }
  }
  px = Math.max(bounds.min + r, Math.min(bounds.max - r, px));
  pz = Math.max(bounds.min + r, Math.min(bounds.max - r, pz));
  return { x: px, z: pz };
}

export function dist2(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}
