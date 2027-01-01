import * as THREE from 'three';
import { PLAYER_STEP, resolveCapsule, supportHeight, type AABB } from './Collision';
import { animateWalk, attachWeaponMesh, createCharacter } from './Humanoid';
import { MAX_HP, START_CASH, START_HP } from '../data/economy';
import type { WeaponId } from './types';

export class Player {
  readonly mesh: THREE.Group;
  x = -8.8;
  y = 0;
  z = 10.6;
  vy = 0;
  yaw = 0;
  pitch = 0.28;
  hp = START_HP;
  maxHp = MAX_HP;
  armor = 0;
  maxArmor = 0;
  cash = START_CASH;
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
  exhausted = false;
  skating = false;
  boardVx = 0;
  boardVz = 0;
  bailTimer = 0;
  hasBoard = false;
  boardMesh: THREE.Group | null = null;
  speedMul = 1;
  regenLeft = 0;
  regenRate = 3.2;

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

  resetMotion(): void {
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.crouching = false;
    this.sprinting = false;
    this.exhausted = false;
    this.stamina = this.maxStamina;
    this.attackCd = 0;
    this.invuln = 0;
    this.skating = false;
    this.boardVx = 0;
    this.boardVz = 0;
    this.bailTimer = 0;
    this.speedMul = 1;
    this.regenLeft = 0;
    this.regenRate = 3.2;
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
    opts: { sprint: boolean; jump: boolean; crouch: boolean; sprintRank: number; skate?: boolean },
    colliders: AABB[],
    bounds: { min: number; max: number },
  ): void {
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.bailTimer = Math.max(0, this.bailTimer - dt);
    if (this.regenLeft > 0) {
      this.regenLeft = Math.max(0, this.regenLeft - dt);
      this.hp = Math.min(this.maxHp, this.hp + this.regenRate * dt);
    }
    this.maxStamina = 100 + opts.sprintRank * 25;
    if (this.stamina <= 0) this.exhausted = true;
    if (!opts.sprint || this.stamina >= 20) this.exhausted = false;
    if (opts.skate && this.hasBoard && this.bailTimer <= 0) this.skating = !this.skating;
    if (this.skating && opts.crouch) {
      this.skating = false;
      this.boardVx *= 0.25;
      this.boardVz *= 0.25;
    }
    if (!this.hasBoard) this.skating = false;
    this.crouching = opts.crouch && this.vy <= 0.05 && !this.skating;

    const wantsSprint =
      opts.sprint &&
      !this.skating &&
      !this.crouching &&
      !this.exhausted &&
      this.stamina > 1 &&
      Math.hypot(move.x, move.z) > 0.1;
    this.sprinting = wantsSprint;
    if (wantsSprint) {
      const drain = 22 - opts.sprintRank * 5;
      this.stamina = Math.max(0, this.stamina - drain * dt);
      if (this.stamina <= 0) this.exhausted = true;
      this.hp = Math.max(1, this.hp - (1.6 - opts.sprintRank * 0.4) * dt);
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
    }

    let speed = this.speed * this.speedMul;
    if (this.crouching) speed *= 0.48;
    else if (wantsSprint) speed *= 1.45 + opts.sprintRank * 0.18;
    if (this.bailTimer > 0) speed *= 0.35;

    const sin = Math.sin(camYaw);
    const cos = Math.cos(camYaw);
    const forwardX = sin;
    const forwardZ = cos;
    const rightX = cos;
    const rightZ = -sin;
    const wx = move.x * rightX + -move.z * forwardX;
    const wz = move.x * rightZ + -move.z * forwardZ;
    const moving = Math.hypot(wx, wz) > 0.01;
    const step = this.grounded ? PLAYER_STEP : 0.12;
    let impact = 0;
    const substep = (dx: number, dz: number) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (this.radius * 0.45)));
      for (let i = 0; i < steps; i++) {
        this.x += dx / steps;
        this.z += dz / steps;
        const resolved = resolveCapsule(this.x, this.z, this.y, this.radius, this.height, colliders, bounds, step);
        impact = Math.max(impact, Math.hypot(resolved.x - this.x, resolved.z - this.z));
        this.x = resolved.x;
        this.z = resolved.z;
      }
    };
    if (this.skating) {
      const push = moving ? 9.2 : 0;
      if (moving) {
        this.boardVx += wx * push * dt;
        this.boardVz += wz * push * dt;
        const targetYaw = Math.atan2(this.boardVx || wx, this.boardVz || wz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 4.2);
      }
      const drag = moving ? 0.55 : 1.8;
      this.boardVx *= Math.max(0, 1 - drag * dt);
      this.boardVz *= Math.max(0, 1 - drag * dt);
      const spd = Math.hypot(this.boardVx, this.boardVz);
      const cap = 11.5;
      if (spd > cap) {
        this.boardVx *= cap / spd;
        this.boardVz *= cap / spd;
      }
      substep(this.boardVx * dt, this.boardVz * dt);
      this.walkT += dt * (0.6 + spd * 0.12);
    } else if (moving) {
      this.boardVx = 0;
      this.boardVz = 0;
      substep(wx * speed * dt, wz * speed * dt);
      this.yaw = Math.atan2(wx, wz);
      this.walkT += dt * (wantsSprint ? 1.35 : this.crouching ? 0.7 : 1);
    } else {
      this.boardVx = 0;
      this.boardVz = 0;
      this.yaw = camYaw;
    }

    if (opts.jump && this.grounded && !this.crouching && this.bailTimer <= 0) {
      // Dumpsters are 1.2 m. A full hop from the lid used to clear 2.2 m alley fences.
      const elevated = this.y > 0.4;
      this.vy = this.skating ? (elevated ? 5.4 : 8.4) : elevated ? 5.2 : 7.5;
      this.grounded = false;
    }
    if (!this.grounded) {
      this.vy -= 18 * dt;
      this.y += this.vy * dt;
    } else {
      this.vy = 0;
    }

    const resolved = resolveCapsule(this.x, this.z, this.y, this.radius, this.height, colliders, bounds, step);
    const hit = Math.max(impact, Math.hypot(resolved.x - this.x, resolved.z - this.z));
    const boardSpeed = Math.hypot(this.boardVx, this.boardVz);
    this.x = resolved.x;
    this.z = resolved.z;
    if (this.skating && hit > 0.08 && boardSpeed > 5.2) {
      this.skating = false;
      this.bailTimer = 0.85;
      this.boardVx = 0;
      this.boardVz = 0;
      this.hp = Math.max(1, this.hp - 4);
    } else if (this.skating && hit > 0.02) {
      this.boardVx *= 0.35;
      this.boardVz *= 0.35;
    }
    const floor = supportHeight(this.x, this.z, this.radius, colliders, this.y, this.grounded ? PLAYER_STEP : 0.12);
    if (this.y <= floor && this.vy <= 0) {
      this.y = floor;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    animateWalk(this.mesh, this.walkT, this.skating ? false : moving, this.crouching);
    this.syncMesh();
    this.syncBoard();
  }

  setBoard(on: boolean, scene?: THREE.Scene): void {
    this.hasBoard = on;
    if (!on) this.skating = false;
    if (on && !this.boardMesh && scene) {
      const board = new THREE.Group();
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.05, 0.82),
        new THREE.MeshStandardMaterial({ color: 0xc45a2a, roughness: 0.55 }),
      );
      board.add(deck);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
      for (const wz of [-0.28, 0.28]) {
        for (const wx of [-0.1, 0.1]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), wheelMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(wx, -0.04, wz);
          board.add(wheel);
        }
      }
      board.visible = false;
      scene.add(board);
      this.boardMesh = board;
    }
    if (this.boardMesh) this.boardMesh.visible = this.skating;
  }

  private syncBoard(): void {
    if (!this.boardMesh) return;
    this.boardMesh.visible = this.skating;
    this.boardMesh.position.set(this.x, this.y + 0.08, this.z);
    this.boardMesh.rotation.y = this.yaw;
  }
}
