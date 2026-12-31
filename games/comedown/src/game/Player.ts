import * as THREE from 'three';
import { resolveWorld, type AABB } from './Collision';
import { animateWalk, attachWeaponMesh, createHumanoid } from './Humanoid';
import type { WeaponId } from './types';

export class Player {
  readonly mesh: THREE.Group;
  x = 0;
  z = 6;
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
  radius = 0.42;
  speed = 5.2;

  constructor(scene: THREE.Scene) {
    this.mesh = createHumanoid(
      { skin: 0xb07850, shirt: 0x3d5a78, pants: 0x2a3040, hair: 0x1a120c },
      1,
    );
    scene.add(this.mesh);
    this.syncMesh();
  }

  syncMesh(): void {
    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = this.yaw;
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
    sprint: boolean,
    colliders: AABB[],
    bounds: { min: number; max: number },
  ): void {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    const speed = this.speed * (sprint ? 1.55 : 1);
    const sin = Math.sin(camYaw);
    const cos = Math.cos(camYaw);
    // Camera at yaw 0 sits on -Z looking toward +Z, so W (move.z = -1) walks +Z.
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
      this.walkT += dt;
    } else {
      this.yaw = camYaw;
    }
    const resolved = resolveWorld(this.x, this.z, this.radius, colliders, bounds);
    this.x = resolved.x;
    this.z = resolved.z;
    animateWalk(this.mesh, this.walkT, moving);
    this.syncMesh();
  }
}
