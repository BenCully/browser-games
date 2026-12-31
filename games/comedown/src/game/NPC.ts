import * as THREE from 'three';
import { PLAYER_STEP, circleHitsAabb, dist2, resolveCapsule, supportHeight, type AABB } from './Collision';
import { animateWalk, createCharacter, disposeCharacter } from './Humanoid';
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

  constructor(scene: THREE.Scene, role: NpcRole, x: number, z: number, name: string) {
    this.id = nextId++;
    this.role = role;
    this.x = x;
    this.z = z;
    this.targetX = x;
    this.targetZ = z;
    this.homeX = x;
    this.homeZ = z;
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
    const shirt = (this.mesh.userData.parts as { torso: THREE.Mesh }).torso.material as THREE.MeshStandardMaterial & {
      emissive: THREE.Color;
      emissiveIntensity: number;
    };
    if (this.role !== 'dealer_face' || !this.truth) return;
    // Subtle tells
    if (this.truth === 'cop') {
      shirt.color.setHex(copTellRank > 0 ? 0x243656 : 0x1c3328);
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
        shirt.emissive = new THREE.Color(0x2244aa);
        shirt.emissiveIntensity = 0.25;
      }
    } else if (this.truth === 'rival') {
      shirt.color.setHex(0x3a2418);
    } else if (this.truth === 'worker') {
      shirt.color.setHex(0x4a2838);
    } else {
      shirt.color.setHex(0x1a3a28);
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

  pickWander(bounds: { min: number; max: number }): void {
    if (this.staysNearPost()) {
      if (this.role === 'bodega_clerk' || this.role === 'trap_dealer' || this.role === 'barber') {
        // Stay on the clerk side of the counter and only shuffle along the back wall.
        this.targetX = this.homeX;
        this.targetZ = this.homeZ + (Math.random() - 0.5) * 1.2;
        this.state = 'wander';
        return;
      }
      const radius = this.role === 'clerk' || this.role === 'gun_clerk' ? 1.1 : 3.2;
      this.targetX = this.homeX + (Math.random() - 0.5) * radius * 2;
      this.targetZ = this.homeZ + (Math.random() - 0.5) * radius * 2;
    } else {
      this.targetX = bounds.min + 6 + Math.random() * (bounds.max - bounds.min - 12);
      this.targetZ = bounds.min + 6 + Math.random() * (bounds.max - bounds.min - 12);
    }
    this.state = 'wander';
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
  ): void {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.barkCd -= dt;
    if (this.state === 'down') {
      this.downTimer -= dt;
      if (this.downTimer <= 0) {
        this.hp = this.maxHp;
        this.x = this.homeX;
        this.z = this.homeZ;
        this.y = 0;
        this.mesh.rotation.x = 0;
        if (this.recruited) this.state = this.job === 'follow' ? 'follow' : 'work';
        else {
          this.state = 'wander';
          this.pickWander(bounds);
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
    if (this.role === 'cop_patrol' && heat >= 35 && d2p < 28 * 28 * notice * notice) this.state = 'chase';
    if (this.recruited && this.job === 'follow') this.state = 'follow';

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
      tx = this.x + (this.x - playerX);
      tz = this.z + (this.z - playerZ);
      spd = 4.2;
    } else if (this.state === 'work') {
      spd = 3.2;
    } else {
      if (dist2(this.x, this.z, this.targetX, this.targetZ) < 1.2) this.pickWander(bounds);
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

    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    const moving = dist > 0.15;
    if (moving) {
      const mx = (dx / dist) * spd * dt;
      const mz = (dz / dist) * spd * dt;
      const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / (this.radius * 0.45)));
      for (let i = 0; i < steps; i++) {
        this.x += mx / steps;
        this.z += mz / steps;
        const resolved = resolveCapsule(this.x, this.z, this.y, this.radius, 1.6, colliders, bounds, 0.22);
        this.x = resolved.x;
        this.z = resolved.z;
      }
      this.yaw = Math.atan2(dx, dz);
      this.walkT += dt;
    }
    if (this.role === 'bodega_clerk' || this.role === 'trap_dealer' || this.role === 'barber') {
      if (this.role === 'bodega_clerk') this.x = Math.min(this.x, this.homeX + 0.15);
      else this.x = Math.max(this.x, this.homeX - 0.15);
      if (this.state !== 'fight' && this.state !== 'chase') {
        this.yaw = this.role === 'bodega_clerk' ? Math.PI / 2 : -Math.PI / 2;
      }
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

  add('dealer_face', 13.4, -18, 'Corner Face');
  add('dealer_face', -12.6, 9.2, 'Alley Face');
  add('dealer_face', 18.6, 7.4, 'Fence Face');
  add('dealer_face', -13.2, 24, 'South Face');
  add('dealer_face', 18.2, -16, 'Court Face');
  add('dealer_face', -22, -13.2, 'West Face');

  add('buyer', 13.6, 16.4, 'Tuesday');
  add('buyer', -10, -6.6, 'Needles');
  add('buyer', 14, -16, 'Softserve');
  add('buyer', -12.6, 20, 'Coupon');

  add('cop_patrol', 13.4, -20, 'Officer Maybe');
  add('cop_patrol', 13.6, 18.6, 'Officer Cardio');

  add('rival', -12.6, -18, 'Brick');
  add('rival', 24, 14, 'Loose Screw');

  add('worker', 18.4, -6.8, 'Velvet');
  add('worker', -13.0, 16.5, 'Night Shift');

  add('wanderer', -10.4, 9.8, 'Bus Misser');
  add('wanderer', -8, 12.4, 'Cousin');
  add('wanderer', 10, -6.6, 'Sidewalk Phil');
  add('wanderer', -32.4, -6.6, 'L Train Larry');
  add('wanderer', 8, 26.4, 'Hot Cheeto');
  add('wanderer', -31.6, 26, 'Scrap Neighbor');

  add('clerk', 14.8, 7.4, 'Register Reggie');
  add('gun_clerk', 16.5, 25.85, 'Clip Joint Carl');
  add('bodega_clerk', -44.8, 22.4, 'Owl Mart Odie');
  add('trap_dealer', 44.8, -28.2, 'Back Room Bo');
  add('barber', 44.8, 42.0, 'Clipper Cass');
  for (const npc of list) {
    if (npc.role === 'bodega_clerk') npc.yaw = Math.PI / 2;
    if (npc.role === 'trap_dealer' || npc.role === 'barber') npc.yaw = -Math.PI / 2;
    npc.sync();
  }

  return list;
}
