import * as THREE from 'three';
import { resolveCapsule, supportHeight, type AABB } from './Collision';
import { animateWalk, attachWeaponMesh, createCharacter } from './Humanoid';
import type { WeaponId } from './types';

export class Player {
  readonly mesh: THREE.Group;
  x = 0;
  y = 0;
  z = 6;
  vy = 0;
  yaw = 0;
  pitch = 0.28;
  hp = 72;
  maxHp = 100;
  armor = 0;
  maxArmor = 0;
  cash = 45;
  product = 0;
  scrap = 0;
  weapon: WeaponId = 'fists';
  attackCd = 0;
  invuln = 0;
  walkT = 0;
  radius = 0.38;
  speed = 5.2;
  stamina = 100;
  maxStamina = 100;
  crouching = false;
  grounded = true;
  sprinting = false;

  constructor(scene: THREE.Scene) {
    this.mesh = createCharacter('player', 1);
    scene.add(this.mesh);
    this.syncMesh();
  }

  get height(): number {
    return this.crouching ? 1.15 : 1.72;
  }

  syncMesh(): void {
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.yaw;
    this.mesh.scale.y = 1;
  }

  setWeapon(id: WeaponId): void {
    this.weapon = id;
    attachWeaponMesh(this.mesh, id);
  }

  takeDamage(amount: number): number {
    if (this.invuln > 0) return 0;
    let dmg = amount;
    if (this.armor > 0) {
      const soak = Math.min(this.armor, dmg * 0.6);
      this.armor -= soak;
      dmg -= soak;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = 0.35;
    return dmg;
  }

  update(
    dt: number,
    move: { x: number; z: number },
    camYaw: number,
    opts: { sprint: boolean; jump: boolean; crouch: boolean; sprintRank: number },
    colliders: AABB[],
    bounds: { min: number; max: number },
  ): void {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.crouching = opts.crouch && this.grounded;
    this.maxStamina = 100 + opts.sprintRank * 25;

    const wantsSprint = opts.sprint && !this.crouching && this.stamina > 1 && Math.hypot(move.x, move.z) > 0.1;
    this.sprinting = wantsSprint;
    if (wantsSprint) {
      const drain = 22 - opts.sprintRank * 5;
      this.stamina = Math.max(0, this.stamina - drain * dt);
      this.hp = Math.max(1, this.hp - (1.6 - opts.sprintRank * 0.4) * dt);
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
    }

    let speed = this.speed;
    if (this.crouching) speed *= 0.48;
    else if (wantsSprint) speed *= 1.45 + opts.sprintRank * 0.18;

    const sin = Math.sin(camYaw);
    const cos = Math.cos(camYaw);
    const forwardX = sin;
    const forwardZ = cos;
    const rightX = cos;
    const rightZ = -sin;
    const wx = move.x * rightX + -move.z * forwardX;
    const wz = move.x * rightZ + -move.z * forwardZ;
    const moving = Math.hypot(wx, wz) > 0.01;
    if (moving) {
      this.x += wx * speed * dt;
      this.z += wz * speed * dt;
      this.yaw = Math.atan2(wx, wz);
      this.walkT += dt * (wantsSprint ? 1.35 : this.crouching ? 0.7 : 1);
    } else {
      this.yaw = camYaw;
    }

    if (opts.jump && this.grounded && !this.crouching) {
      this.vy = 7.5;
      this.grounded = false;
    }
    if (!this.grounded) {
      this.vy -= 18 * dt;
      this.y += this.vy * dt;
    } else {
      this.vy = 0;
    }

    const resolved = resolveCapsule(this.x, this.z, this.y, this.radius, this.height, colliders, bounds, this.grounded ? 0.48 : 0.12);
    this.x = resolved.x;
    this.z = resolved.z;

    const floor = supportHeight(this.x, this.z, this.radius * 0.7, colliders, this.y);
    if (this.y <= floor && this.vy <= 0) {
      this.y = floor;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    animateWalk(this.mesh, this.walkT, moving, this.crouching);
    this.syncMesh();
  }
}
