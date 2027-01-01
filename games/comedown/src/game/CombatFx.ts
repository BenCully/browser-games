import * as THREE from 'three';
import type { GfxMode } from './Look';

const FLASH_POOL = 6;
const TRACER_POOL = 10;
const POP_POOL = 16;
const HITSTOP_SEC = 0.045;
const FLASH_LIFE = 0.12;
const FLASH_LIFE_LOW = 0.09;
const TRACER_LIFE = 0.12;

interface Popup {
  el: HTMLDivElement;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  active: boolean;
  sx: number;
  sy: number;
  fade: number;
}

export class CombatFx {
  readonly group = new THREE.Group();
  hitstopLeft = 0;
  flashCount = 0;
  tracerCount = 0;
  popupCount = 0;
  lastHitstop = 0;
  lastTracerLen = 0;
  private holdHitstop = false;
  private flashes: THREE.Mesh[] = [];
  private flashMats: THREE.MeshBasicMaterial[] = [];
  private flashLife: number[] = [];
  private flashMax: number[] = [];
  private tracers: THREE.Mesh[] = [];
  private tracerMats: THREE.MeshBasicMaterial[] = [];
  private tracerLife: number[] = [];
  private tracerMax: number[] = [];
  private tracerEnds = new Float32Array(TRACER_POOL * 6);
  private pops: Popup[] = [];
  private layer: HTMLDivElement;
  private gfx: GfxMode = 'full';
  private reduced = false;
  private motionMq: MediaQueryList | null = null;
  private readonly onMotionChange = (): void => this.syncMotionPref();
  private readonly proj = new THREE.Vector3();
  private readonly tracerDir = new THREE.Vector3();
  private readonly tracerSide = new THREE.Vector3();
  private readonly tracerToCam = new THREE.Vector3();
  private readonly tracerBasis = new THREE.Matrix4();
  private flashCursor = 0;
  private tracerCursor = 0;
  private popCursor = 0;
  private livePops = 0;

  constructor(scene: THREE.Scene, uiRoot: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.className = 'fx-popups';
    this.layer.setAttribute('aria-hidden', 'true');
    uiRoot.appendChild(this.layer);
    const flashMap = makeFlashTexture();
    const flashGeo = new THREE.PlaneGeometry(0.34, 0.34);
    const tracerGeo = new THREE.PlaneGeometry(1, 0.16);
    for (let i = 0; i < FLASH_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff4c2,
        map: flashMap,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(flashGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 12;
      this.group.add(mesh);
      this.flashes.push(mesh);
      this.flashMats.push(mat);
      this.flashLife.push(0);
      this.flashMax.push(FLASH_LIFE);
    }
    for (let i = 0; i < TRACER_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff3b0,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 11;
      this.group.add(mesh);
      this.tracers.push(mesh);
      this.tracerMats.push(mat);
      this.tracerLife.push(0);
      this.tracerMax.push(TRACER_LIFE);
    }
    for (let i = 0; i < POP_POOL; i++) {
      const el = document.createElement('div');
      el.className = 'fx-pop';
      el.style.display = 'none';
      el.style.visibility = 'hidden';
      this.layer.appendChild(el);
      this.pops.push({ el, life: 0, maxLife: 0.7, x: 0, y: 0, z: 0, vy: 0, active: false, sx: -9999, sy: -9999, fade: -1 });
    }
    this.group.visible = false;
    scene.add(this.group);
    this.syncMotionPref();
    if (typeof window !== 'undefined') {
      this.motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.motionMq.addEventListener('change', this.onMotionChange);
    }
  }

  setGfx(mode: GfxMode): void {
    this.gfx = mode;
  }

  syncMotionPref(): void {
    this.reduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  juiceEnabled(): boolean {
    return this.gfx !== 'off' && !this.reduced;
  }

  frozen(): boolean {
    return this.holdHitstop || this.hitstopLeft > 0;
  }

  triggerHitstop(): void {
    if (this.reduced || this.gfx === 'off') return;
    this.hitstopLeft = HITSTOP_SEC;
    this.lastHitstop = HITSTOP_SEC;
    this.holdHitstop = true;
  }

  muzzle(x: number, y: number, z: number): void {
    if (!this.juiceEnabled()) return;
    if (this.gfx === 'low' && this.flashLife.some((life) => life > 0)) return;
    const idx = this.flashCursor;
    this.flashCursor = (this.flashCursor + 1) % FLASH_POOL;
    const mesh = this.flashes[idx]!;
    mesh.visible = true;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(this.gfx === 'low' ? 0.72 : 1);
    const life = this.gfx === 'low' ? FLASH_LIFE_LOW : FLASH_LIFE;
    this.flashLife[idx] = life;
    this.flashMax[idx] = life;
    this.flashMats[idx]!.opacity = 0.95;
    this.flashCount += 1;
    this.group.visible = true;
  }

  tracer(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    if (!this.juiceEnabled() || this.gfx === 'low') return;
    const idx = this.tracerCursor;
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_POOL;
    const mesh = this.tracers[idx]!;
    const base = idx * 6;
    this.tracerEnds[base] = x0;
    this.tracerEnds[base + 1] = y0;
    this.tracerEnds[base + 2] = z0;
    this.tracerEnds[base + 3] = x1;
    this.tracerEnds[base + 4] = y1;
    this.tracerEnds[base + 5] = z1;
    mesh.visible = true;
    mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
    this.tracerLife[idx] = TRACER_LIFE;
    this.tracerMax[idx] = TRACER_LIFE;
    this.tracerMats[idx]!.opacity = 0.96;
    this.lastTracerLen = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    this.tracerCount += 1;
    this.group.visible = true;
  }

  popup(kind: 'cash' | 'dmg' | 'hurt', amount: number, worldX: number, worldY: number, worldZ: number): void {
    const pop = this.pops[this.popCursor]!;
    this.popCursor = (this.popCursor + 1) % POP_POOL;
    if (!pop.active) this.livePops += 1;
    pop.active = true;
    pop.sx = -9999;
    pop.sy = -9999;
    pop.fade = -1;
    pop.life = this.reduced ? 0.7 : 1.05;
    pop.maxLife = pop.life;
    pop.x = worldX;
    pop.y = worldY;
    pop.z = worldZ;
    pop.vy = this.reduced ? 0 : 0.85;
    const n = Math.round(amount);
    pop.el.textContent = kind === 'cash' ? `+$${n}` : `-${n}`;
    pop.el.className = `fx-pop ${kind}`;
    pop.el.style.display = 'block';
    pop.el.style.visibility = 'hidden';
    pop.el.style.opacity = '0';
    this.popupCount += 1;
  }

  present(camera: THREE.Camera, width: number, height: number): void {
    let live = this.frozen();
    for (let i = 0; i < FLASH_POOL; i++) {
      if (this.flashLife[i]! <= 0) continue;
      const mesh = this.flashes[i]!;
      mesh.visible = true;
      mesh.quaternion.copy(camera.quaternion);
      const fade = Math.max(0, this.flashLife[i]! / (this.flashMax[i] || FLASH_LIFE));
      this.flashMats[i]!.opacity = 0.95 * fade;
      live = true;
    }
    for (let i = 0; i < TRACER_POOL; i++) {
      if (this.tracerLife[i]! <= 0) continue;
      const mesh = this.tracers[i]!;
      const base = i * 6;
      const x0 = this.tracerEnds[base]!;
      const y0 = this.tracerEnds[base + 1]!;
      const z0 = this.tracerEnds[base + 2]!;
      const x1 = this.tracerEnds[base + 3]!;
      const y1 = this.tracerEnds[base + 4]!;
      const z1 = this.tracerEnds[base + 5]!;
      this.tracerDir.set(x1 - x0, y1 - y0, z1 - z0);
      const len = this.tracerDir.length() || 0.01;
      this.tracerDir.multiplyScalar(1 / len);
      mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
      this.tracerToCam.copy(camera.position).sub(mesh.position);
      this.tracerSide.crossVectors(this.tracerDir, this.tracerToCam);
      if (this.tracerSide.lengthSq() < 1e-6) this.tracerSide.set(0, 1, 0);
      else this.tracerSide.normalize();
      this.tracerToCam.crossVectors(this.tracerSide, this.tracerDir).normalize();
      this.tracerBasis.makeBasis(this.tracerDir, this.tracerSide, this.tracerToCam);
      mesh.quaternion.setFromRotationMatrix(this.tracerBasis);
      mesh.scale.set(len, 1, 1);
      mesh.visible = true;
      const fade = Math.max(0, this.tracerLife[i]! / (this.tracerMax[i] || TRACER_LIFE));
      this.tracerMats[i]!.opacity = 0.96 * fade;
      live = true;
    }
    this.group.visible = live;
    if (this.livePops <= 0) return;
    for (const pop of this.pops) {
      if (!pop.active) continue;
      this.proj.set(pop.x, pop.y, pop.z).project(camera);
      if (this.proj.z < -1 || this.proj.z > 1) {
        pop.el.style.visibility = 'hidden';
        continue;
      }
      const sx = ((this.proj.x * 0.5 + 0.5) * width + 0.5) | 0;
      const sy = ((-this.proj.y * 0.5 + 0.5) * height + 0.5) | 0;
      const fade = Math.max(0, Math.round((pop.life / pop.maxLife) * 20) / 20);
      if (sx !== pop.sx || sy !== pop.sy) {
        pop.sx = sx;
        pop.sy = sy;
        pop.el.style.transform = 'translate(' + sx + 'px,' + sy + 'px) translate(-50%, -50%)';
      }
      if (fade !== pop.fade) {
        pop.fade = fade;
        pop.el.style.opacity = String(fade);
      }
      pop.el.style.visibility = 'visible';
    }
  }

  tick(dt: number): void {
    const step = Math.min(dt, 0.05);
    if (this.holdHitstop) this.holdHitstop = false;
    else if (this.hitstopLeft > 0) this.hitstopLeft = Math.max(0, this.hitstopLeft - step);
    for (let i = 0; i < FLASH_POOL; i++) {
      if (this.flashLife[i]! <= 0) continue;
      this.flashLife[i]! -= step;
      if (this.flashLife[i]! <= 0) this.flashes[i]!.visible = false;
    }
    for (let i = 0; i < TRACER_POOL; i++) {
      if (this.tracerLife[i]! <= 0) continue;
      this.tracerLife[i]! -= step;
      if (this.tracerLife[i]! <= 0) this.tracers[i]!.visible = false;
    }
    for (const pop of this.pops) {
      if (!pop.active) continue;
      pop.life -= step;
      pop.y += pop.vy * step;
      if (pop.life <= 0) {
        pop.active = false;
        pop.el.style.display = 'none';
        pop.el.style.visibility = 'hidden';
        this.livePops = Math.max(0, this.livePops - 1);
      }
    }
  }

  clear(): void {
    this.hitstopLeft = 0;
    this.holdHitstop = false;
    this.group.visible = false;
    for (let i = 0; i < FLASH_POOL; i++) {
      this.flashLife[i] = 0;
      this.flashes[i]!.visible = false;
    }
    for (let i = 0; i < TRACER_POOL; i++) {
      this.tracerLife[i] = 0;
      this.tracers[i]!.visible = false;
    }
    for (const pop of this.pops) {
      pop.active = false;
      pop.el.style.display = 'none';
      pop.el.style.visibility = 'hidden';
    }
    this.livePops = 0;
  }

  snapshot(): {
    hitstopLeft: number;
    lastHitstop: number;
    flashes: number;
    tracers: number;
    popups: number;
    liveFlash: number;
    liveTracer: number;
    livePop: number;
    lastTracerLen: number;
    frozen: boolean;
  } {
    return {
      hitstopLeft: this.hitstopLeft,
      lastHitstop: this.lastHitstop,
      flashes: this.flashCount,
      tracers: this.tracerCount,
      popups: this.popupCount,
      liveFlash: this.flashes.filter((m) => m.visible).length,
      liveTracer: this.tracers.filter((m) => m.visible).length,
      livePop: this.pops.filter((p) => p.active).length,
      lastTracerLen: this.lastTracerLen,
      frozen: this.frozen(),
    };
  }
}

function makeFlashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  glow.addColorStop(0, 'rgba(255,255,230,1)');
  glow.addColorStop(0.28, 'rgba(255,214,96,0.92)');
  glow.addColorStop(0.62, 'rgba(255,140,40,0.35)');
  glow.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
