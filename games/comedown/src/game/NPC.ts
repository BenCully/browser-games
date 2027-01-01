import * as THREE from 'three';
import { PLAYER_STEP, circleHitsAabb, dist2, resolveCapsule, supportHeight, type AABB } from './Collision';
import { animateWalk, createCharacter, disposeCharacter } from './Humanoid';
import { NPC_SPAWNS } from './layout';
import { pointBlocked, steerTarget, type NavNeighbor } from './Nav';
import type { DealerTruth, NpcRole, WeaponId } from './types';

export type NpcState = 'wander' | 'idle' | 'flee' | 'chase' | 'fight' | 'down' | 'follow' | 'work';

export const INTERACT_RANGE = 1.85;
export const BARK_RANGE = 6.4;

let nextId = 1;

export class NPC {
  readonly id: number;
  mesh: THREE.Group;
  role: NpcRole;
  truth: DealerTruth | null = null;
  revealed = false;
  x: number;
  z: number;
  yaw = 0;
  hp: number;
  maxHp: number;
  state: NpcState = 'wander';
  walkT = Math.random() * 10;
  radius = 0.4;
  y = 0;
  speed = 2.2;
  targetX: number;
  targetZ: number;
  attackCd = 0;
  barkCd = 4 + Math.random() * 8;
  downTimer = 0;
  weaponDrop: WeaponId | null = null;
  tell: 'none' | 'cop' | 'rival' | 'worker' | 'dealer' = 'none';
  name: string;
  recruited = false;
  job: 'follow' | 'sell' | 'scrap' | null = null;
  jobTimer = 0;
  voiceKey: string;
  homeX: number;
  homeZ: number;
  robbed = false;
  pickCd = 0;
  scrapTargetId: string | null = null;
  scrapStuckT = 0;
  scrapLastX = 0;
  scrapLastZ = 0;
  navStuckT = 0;
  navStuckFlips = 0;
  navLastX = 0;
  navLastZ = 0;
  navWindowT = 0;
  fleeDetourT = 0;
  navSide = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: THREE.Scene, role: NpcRole, x: number, z: number, name: string) {
    this.id = nextId++;
    this.role = role;
    this.x = x;
    this.z = z;
    this.targetX = x;
    this.targetZ = z;
    this.homeX = x;
    this.homeZ = z;
    this.navLastX = x;
    this.navLastZ = z;
    this.name = name;
    this.voiceKey = voiceFor(role);
    this.maxHp = role === 'cop_patrol' || role === 'rival' ? 55 : role === 'gun_clerk' ? 48 : 36;
    this.hp = this.maxHp;
    this.mesh = createCharacter(role, role === 'cop_patrol' ? 1.05 : role === 'buyer' ? 0.94 : 1);
    scene.add(this.mesh);
    this.sync();
    if (role === 'dealer_face') this.assignTruth();
    if (role === 'trap_dealer') {
      this.truth = Math.random() < 0.22 ? 'cop' : 'dealer';
      this.tell = this.truth === 'cop' ? 'cop' : 'dealer';
    }
    if (role === 'rival') this.weaponDrop = Math.random() < 0.45 ? 'knife' : 'bat';
    if (role === 'cop_patrol') this.weaponDrop = Math.random() < 0.35 ? 'pistol' : 'pipe';
  }

  assignTruth(): void {
    const r = Math.random();
    if (r < 0.42) this.truth = 'dealer';
    else if (r < 0.62) this.truth = 'cop';
    else if (r < 0.82) this.truth = 'rival';
    else this.truth = 'worker';
    this.tell =
      this.truth === 'cop'
        ? 'cop'
        : this.truth === 'rival'
          ? 'rival'
          : this.truth === 'worker'
            ? 'worker'
            : 'dealer';
    this.applyTellVisual(0);
  }

  applySavedTruth(truth: DealerTruth): void {
    this.truth = truth;
    this.tell =
      truth === 'cop' ? 'cop' : truth === 'rival' ? 'rival' : truth === 'worker' ? 'worker' : 'dealer';
  }

  markDown(): void {
    this.hp = 0;
    this.state = 'down';
    this.downTimer = Math.max(this.downTimer, 48);
    this.sync();
  }

  applyTellVisual(copTellRank: number): void {
    if (this.role !== 'dealer_face' || !this.truth) return;
    const cloth: Array<THREE.MeshStandardMaterial & { emissive: THREE.Color; emissiveIntensity: number }> = [];
    this.mesh.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.userData.tellCloth) return;
      const material = mesh.material as THREE.MeshStandardMaterial & { emissive: THREE.Color; emissiveIntensity: number };
      if (!cloth.includes(material)) cloth.push(material);
    });
    const shirt = cloth[0];
    if (!shirt) return;
    const paint = (hex: number) => {
      for (const material of cloth) material.color.setHex(hex);
    };
    // Subtle tells
    if (this.truth === 'cop') {
      paint(copTellRank > 0 ? 0x243656 : 0x1c3328);
      if (copTellRank >= 1 && !this.mesh.getObjectByName('tell-badge')) {
        const badge = new THREE.Mesh(
          new THREE.BoxGeometry(0.062, 0.076, 0.018),
          new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.3 }),
        );
        badge.name = 'tell-badge';
        badge.castShadow = false;
        badge.position.set(-0.11, 1.34, 0.155);
        this.mesh.add(badge);
      }
      if (copTellRank >= 2) {
        for (const material of cloth) {
          material.emissive = new THREE.Color(0x2244aa);
          material.emissiveIntensity = 0.25;
        }
      }
    } else if (this.truth === 'rival') {
      paint(0x3a2418);
    } else if (this.truth === 'worker') {
      paint(0x4a2838);
    } else {
      paint(0x1a3a28);
    }
  }

  restyle(scene: THREE.Scene): void {
    disposeCharacter(this.mesh);
    scene.remove(this.mesh);
    this.mesh = createCharacter(this.role, this.role === 'cop_patrol' ? 1.05 : 1);
    scene.add(this.mesh);
    this.sync();
  }

  sync(): void {
    this.mesh.visible = this.state !== 'down' || this.downTimer > 0;
    if (this.state === 'down') {
      this.mesh.position.set(this.x, this.y + 0.28, this.z);
      this.mesh.rotation.set(-1.15, this.yaw, 0.35);
      return;
    }
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.yaw;
    this.mesh.rotation.set(0, this.yaw, this.role === 'buyer' ? 0.04 : 0);
  }

  pickWander(bounds: { min: number; max: number }, colliders: AABB[] = []): void {
    const clear = (x: number, z: number) =>
      colliders.length === 0 || !pointBlocked(x, z, this.radius + 0.08, colliders, this.y);
    if (this.staysNearPost()) {
      if (this.role === 'bodega_clerk' || this.role === 'trap_dealer' || this.role === 'barber') {
        // Stay on the clerk side of the counter and only shuffle along the back wall.
        this.targetX = this.homeX;
        this.targetZ = this.homeZ + (Math.random() - 0.5) * 1.2;
        this.state = 'wander';
        return;
      }
      const radius = this.role === 'clerk' || this.role === 'gun_clerk' ? 1.1 : 3.2;
      this.targetX = this.homeX;
      this.targetZ = this.homeZ;
      for (let i = 0; i < 8; i++) {
        const tx = this.homeX + (Math.random() - 0.5) * radius * 2;
        const tz = this.homeZ + (Math.random() - 0.5) * radius * 2;
        if (!clear(tx, tz)) continue;
        this.targetX = tx;
        this.targetZ = tz;
        break;
      }
    } else {
      this.targetX = this.x;
      this.targetZ = this.z;
      for (let i = 0; i < 10; i++) {
        const tx = bounds.min + 6 + Math.random() * (bounds.max - bounds.min - 12);
        const tz = bounds.min + 6 + Math.random() * (bounds.max - bounds.min - 12);
        if (!clear(tx, tz)) continue;
        this.targetX = tx;
        this.targetZ = tz;
        break;
      }
    }
    this.state = 'wander';
  }

  private beginFleeDetour(playerX: number, playerZ: number, bounds: { min: number; max: number }): void {
    const side = this.navSide;
    let px = -(this.z - playerZ);
    let pz = this.x - playerX;
    const plen = Math.hypot(px, pz) || 1;
    px /= plen;
    pz /= plen;
    this.targetX = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.x + px * side * 4));
    this.targetZ = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.z + pz * side * 4));
    if (Math.hypot(this.targetX - this.x, this.targetZ - this.z) < 0.6) {
      this.targetX = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.x - pz * side * 4));
      this.targetZ = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.z + px * side * 4));
    }
    this.fleeDetourT = 1.4;
  }

  private staysNearPost(): boolean {
    return (
      this.role === 'clerk' ||
      this.role === 'gun_clerk' ||
      this.role === 'bodega_clerk' ||
      this.role === 'trap_dealer' ||
      this.role === 'barber' ||
      this.role === 'dealer_face' ||
      this.role === 'buyer' ||
      this.role === 'worker'
    );
  }

  resolveMove(colliders: AABB[], bounds: { min: number; max: number }): void {
    const resolved = resolveCapsule(this.x, this.z, this.y, this.radius, 1.6, colliders, bounds, 0.22);
    this.x = resolved.x;
    this.z = resolved.z;
  }

  displace(dx: number, dz: number, colliders: AABB[], bounds: { min: number; max: number }): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (this.radius * 0.45)));
    for (let i = 0; i < steps; i++) {
      this.x += dx / steps;
      this.z += dz / steps;
      this.resolveMove(colliders, bounds);
    }
    this.y = supportHeight(this.x, this.z, this.radius, colliders, this.y, PLAYER_STEP);
    this.sync();
  }

  takeDamage(amount: number): boolean {
    if (this.state === 'down') return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.state = 'down';
      this.downTimer = 48 + Math.random() * 18;
      this.mesh.rotation.x = -1.15;
      this.mesh.position.y = 0.28;
      this.hp = 0;
      return true;
    }
    if (this.role === 'wanderer' || this.role === 'buyer' || this.role === 'worker') {
      this.state = 'flee';
    } else {
      this.state = 'fight';
    }
    return false;
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    colliders: AABB[],
    bounds: { min: number; max: number },
    heat: number,
    notice = 1,
    neighbors: NavNeighbor[] = [],
    copHeat = 35,
    copRange = 28,
  ): void {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.pickCd = Math.max(0, this.pickCd - dt);
    this.barkCd -= dt;
    if (this.state === 'down') {
      this.downTimer -= dt;
      if (this.downTimer <= 0) {
        this.hp = this.maxHp;
        this.x = this.homeX;
        this.z = this.homeZ;
        this.y = 0;
        this.robbed = false;
        this.pickCd = 0;
        this.navStuckT = 0;
        this.navStuckFlips = 0;
        this.navWindowT = 0;
        this.fleeDetourT = 0;
        this.navLastX = this.x;
        this.navLastZ = this.z;
        this.mesh.rotation.x = 0;
        this.resolveMove(colliders, bounds);
        if (this.recruited) this.state = this.job === 'follow' ? 'follow' : 'work';
        else {
          this.state = 'wander';
          this.pickWander(bounds, colliders);
        }
        this.sync();
      } else {
        this.mesh.rotation.x = -1.15;
        this.mesh.position.y = 0.28;
        this.mesh.rotation.y = this.yaw;
      }
      return;
    }

    const d2p = dist2(this.x, this.z, playerX, playerZ);
    if (this.role === 'cop_patrol' && heat >= copHeat && d2p < copRange * copRange * notice * notice) this.state = 'chase';
    if (this.recruited && this.job === 'follow') this.state = 'follow';
    this.fleeDetourT = Math.max(0, this.fleeDetourT - dt);
    if (
      this.staysNearPost() &&
      (this.role === 'bodega_clerk' || this.role === 'trap_dealer' || this.role === 'barber' || this.role === 'gun_clerk' || this.role === 'clerk') &&
      (this.state === 'fight' || this.state === 'chase')
    ) {
      const homeD2 = dist2(this.x, this.z, this.homeX, this.homeZ);
      if (d2p > 24 * 24 || homeD2 > 30 * 30) {
        this.state = 'wander';
        this.targetX = this.homeX;
        this.targetZ = this.homeZ;
      }
    }

    let tx = this.targetX;
    let tz = this.targetZ;
    let spd = this.speed;

    if (this.state === 'follow') {
      tx = playerX - 1.4;
      tz = playerZ + 1.2;
      spd = 4.4;
    } else if (this.state === 'chase' || this.state === 'fight') {
      tx = playerX;
      tz = playerZ;
      spd = this.state === 'chase' ? 4.6 : 3.6;
    } else if (this.state === 'flee') {
      if (this.fleeDetourT > 0 && dist2(this.x, this.z, this.targetX, this.targetZ) > 0.6) {
        tx = this.targetX;
        tz = this.targetZ;
      } else {
        tx = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.x + (this.x - playerX)));
        tz = Math.max(bounds.min + 1.2, Math.min(bounds.max - 1.2, this.z + (this.z - playerZ)));
        if (Math.hypot(tx - this.x, tz - this.z) < 0.45) {
          this.beginFleeDetour(playerX, playerZ, bounds);
          tx = this.targetX;
          tz = this.targetZ;
        }
      }
      spd = 4.2;
    } else if (this.state === 'work') {
      spd = 3.2;
    } else {
      if (dist2(this.x, this.z, this.targetX, this.targetZ) < 1.2) this.pickWander(bounds, colliders);
      if (this.staysNearPost()) {
        for (const box of colliders) {
          if ((box.maxY ?? 8) < 0.5) continue;
          if (circleHitsAabb(this.targetX, this.targetZ, this.radius, box)) {
            this.targetX = this.homeX;
            this.targetZ = this.homeZ;
            break;
          }
        }
      }
    }

    const leavingPost = this.state === 'fight' || this.state === 'chase' || this.state === 'flee' || this.state === 'follow';
    const steered = steerTarget({
      id: this.id,
      x: this.x,
      z: this.z,
      y: this.y,
      radius: this.radius,
      homeX: this.homeX,
      homeZ: this.homeZ,
      goalX: tx,
      goalZ: tz,
      leavingPost,
      side: this.navSide,
      colliders,
      bounds,
      neighbors,
    });
    const dx = steered.x - this.x;
    const dz = steered.z - this.z;
    const dist = Math.hypot(dx, dz);
    const goalDist = Math.hypot(tx - this.x, tz - this.z);
    const moving = dist > 0.08 && goalDist > 0.15;
    if (moving) {
      const mx = (dx / dist) * spd * dt;
      const mz = (dz / dist) * spd * dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / (this.radius * 0.45)));
      for (let i = 0; i < steps; i++) {
        this.x += mx / steps;
        this.z += mz / steps;
        this.resolveMove(colliders, bounds);
      }
      this.yaw = Math.atan2(dx, dz);
      this.walkT += dt;
    }
    this.navWindowT += dt;
    if (this.navWindowT >= 0.5) {
      const net = Math.hypot(this.x - this.navLastX, this.z - this.navLastZ);
      const trying =
        moving ||
        ((this.state === 'flee' || this.state === 'chase' || this.state === 'fight') &&
          Math.hypot(tx - this.x, tz - this.z) > 0.05);
      if (trying && net < 0.35) {
        this.navStuckT += this.navWindowT;
        if (this.navStuckT > 0.55) {
          this.navSide *= -1;
          this.navStuckT = 0;
          this.navStuckFlips += 1;
          if (this.navStuckFlips >= 3) {
            this.navStuckFlips = 0;
            if (this.state === 'wander' || this.state === 'idle') this.pickWander(bounds, colliders);
            else if (this.state === 'flee') this.beginFleeDetour(playerX, playerZ, bounds);
          }
        }
      } else if (net >= 0.35) {
        this.navStuckT = 0;
        this.navStuckFlips = 0;
      }
      this.navLastX = this.x;
      this.navLastZ = this.z;
      this.navWindowT = 0;
    }
    const atPost = Math.hypot(this.x - this.homeX, this.z - this.homeZ) < 1.8;
    if (!leavingPost && atPost && (this.role === 'bodega_clerk' || this.role === 'trap_dealer' || this.role === 'barber')) {
      if (this.role === 'bodega_clerk') this.x = Math.min(this.x, this.homeX + 0.15);
      else this.x = Math.max(this.x, this.homeX - 0.15);
      this.resolveMove(colliders, bounds);
      this.yaw = this.role === 'bodega_clerk' ? Math.PI / 2 : -Math.PI / 2;
    }
    this.y = supportHeight(this.x, this.z, this.radius, colliders, this.y, PLAYER_STEP);
    animateWalk(this.mesh, this.walkT, moving);
    this.sync();
  }
}

function voiceFor(role: NpcRole): string {
  if (role === 'dealer_face') return 'dealer';
  if (role === 'cop_patrol') return 'cop';
  if (role === 'rival') return 'rival';
  if (role === 'worker') return 'worker';
  if (role === 'buyer') return 'buyer';
  if (role === 'clerk') return 'clerk';
  if (role === 'gun_clerk') return 'gun_clerk';
  if (role === 'bodega_clerk') return 'bodega';
  if (role === 'trap_dealer') return 'trap';
  if (role === 'barber') return 'barber';
  if (role === 'gang') return 'gang';
  return 'civilian';
}

export function spawnRoster(scene: THREE.Scene): NPC[] {
  const list: NPC[] = [];
  const add = (role: NpcRole, x: number, z: number, name: string) => {
    list.push(new NPC(scene, role, x, z, name));
  };

  for (const spawn of NPC_SPAWNS) add(spawn.role, spawn.x, spawn.z, spawn.name);
  for (const npc of list) {
    if (npc.role === 'bodega_clerk') npc.yaw = Math.PI / 2;
    if (npc.role === 'trap_dealer' || npc.role === 'barber') npc.yaw = -Math.PI / 2;
    npc.sync();
  }

  return list;
}
