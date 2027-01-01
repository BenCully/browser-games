import * as THREE from 'three';
import { bakeMeshesVertexColored, mergeMeshes } from './batch';
import { CityLife } from './CityLife';
import { ShopDress } from './ShopDress';
import { resolveWorld, type AABB } from './Collision';
import { inInterior } from './placement';
import type { GfxMode } from './Look';
import {
  BUILDING_BLOCKS,
  CASH_SPOTS,
  PIGEON_HOMES,
  PLAYER_SPAWN,
  SCRAP_SPOTS,
  SKATE_SPOTS,
  STASH_SPOT,
  WEAPON_SPOTS,
} from './layout';
import { ROADS, type PlacementPoint, type PlacementSnapshot } from './placement';
import type { WeaponId } from './types';

export interface Interactable {
  id: string;
  kind:
    | 'scrap'
    | 'weapon'
    | 'store'
    | 'scrapyard'
    | 'stash'
    | 'cash'
    | 'skate'
    | 'gunshop'
    | 'drop'
    | 'bodega'
    | 'traphouse'
    | 'barber';
  mesh: THREE.Object3D;
  x: number;
  z: number;
  taken?: boolean;
  weapon?: WeaponId;
  cash?: number;
}

export interface StreetLight {
  light: THREE.PointLight;
  bulb: THREE.Mesh;
  base: number;
  flicker: number;
}

export class World {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[] = [];
  readonly interactables: Interactable[] = [];
  readonly lights: StreetLight[] = [];
  private trapBulb: THREE.Mesh | null = null;
  readonly occluders: THREE.Mesh[] = [];
  readonly bounds = { min: -48, max: 48 };
  readonly interiors: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
    // Full Clip Joint floor (8.4 × 7.2 at 16.5, 23.5), including the back-wall weed line at z≈26.6.
    { minX: 12.2, maxX: 20.8, minZ: 19.8, maxZ: 27.2 },
    { minX: -45.9, maxX: -38.5, minZ: 18.2, maxZ: 26.6 },
    { minX: 38.4, maxX: 45.8, minZ: -32.4, maxZ: -24.0 },
    { minX: 38.4, maxX: 45.8, minZ: 37.8, maxZ: 46.2 },
  ];
  readonly doors: Array<{ x: number; z: number; r: number }> = [
    { x: 16.5, z: 20.0, r: 1.6 },
    { x: -38.7, z: 22.4, r: 1.7 },
    { x: 38.6, z: -28.2, r: 1.7 },
    { x: 38.6, z: 42.0, r: 1.7 },
  ];
  readonly buildings: AABB[] = [];
  readonly life: CityLife;
  readonly dress: ShopDress;
  private dropSeq = 0;
  private moon: THREE.DirectionalLight | null = null;
  extraLights: THREE.PointLight[] = [];
  shopLights: THREE.PointLight[] = [];
  private gfxMode: GfxMode = 'full';
  barberNeon: THREE.PointLight | null = null;
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  stashMarker: THREE.Object3D | null = null;
  train: THREE.Group | null = null;
  private trainT = 0;
  private steam: THREE.Mesh | null = null;
  private pigeons: Array<{
    x: number;
    z: number;
    homeX: number;
    homeZ: number;
    yaw: number;
    phase: number;
    scatter: number;
    vx: number;
    vz: number;
    returning: boolean;
  }> = [];
  private pigeonBodies: THREE.InstancedMesh | null = null;
  private pigeonHeads: THREE.InstancedMesh | null = null;
  private pigeonDummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildSky();
    this.buildGround();
    this.buildStreets();
    this.buildBuildings();
    this.buildAlley();
    this.buildPark();
    this.buildScrapyard();
    this.buildVacantLot();
    this.buildCornerStore();
    this.buildGunShop();
    this.buildSkateboards();
    this.buildLTrack();
    this.buildProps();
    this.buildPickups();
    this.buildLights();
    this.dressStreet();
    this.buildWalkIns();
    this.dress = new ShopDress(this);
    this.dress.dressGunShop();
    this.dress.dressWalkIns();
    this.dress.dressLTrack();
    this.life = new CityLife(this);
    this.life.build();
    this.batchStaticWorld();
  }

  placementSnapshot(player: { x: number; z: number }, npcs: Array<{ name: string; role: string; homeX: number; homeZ: number }>): PlacementSnapshot {
    const indoorRoles = new Set(['gun_clerk', 'bodega_clerk', 'trap_dealer', 'barber']);
    const points: PlacementPoint[] = [
      { id: 'player', kind: 'spawn', x: player.x, z: player.z, r: 0.38 },
    ];
    for (const npc of npcs) {
      points.push({
        id: npc.name,
        kind: 'npc-home',
        x: npc.homeX,
        z: npc.homeZ,
        r: 0.4,
        indoor: indoorRoles.has(npc.role),
      });
    }
    for (const it of this.interactables) {
      if (it.kind === 'drop') continue;
      const doorway =
        it.kind === 'store' ||
        it.kind === 'gunshop' ||
        it.kind === 'bodega' ||
        it.kind === 'traphouse' ||
        it.kind === 'barber' ||
        it.kind === 'scrapyard';
      const indoor = it.kind === 'gunshop' || it.kind === 'bodega' || it.kind === 'traphouse' || it.kind === 'barber';
      points.push({
        id: it.id,
        kind: `prop-${it.kind}`,
        x: it.x,
        z: it.z,
        r: it.kind === 'skate' || it.kind === 'stash' ? 0.45 : 0.28,
        indoor,
        doorway,
      });
    }
    for (const prop of this.life.placedProps) {
      points.push(prop);
    }
    for (let i = 0; i < this.pigeons.length; i++) {
      const bird = this.pigeons[i]!;
      points.push({ id: `pigeon-${i}`, kind: 'prop-pigeon', x: bird.homeX, z: bird.homeZ, r: 0.16 });
    }
    return {
      buildings: this.buildings,
      roads: ROADS,
      doors: this.doors,
      interiors: this.interiors,
      colliders: this.colliders,
      points,
      alleyVines: this.life.alleyVineCount,
      alleyVineGap: this.life.alleyVineGap,
      foliageFrontOnly: this.foliageFrontOnly(),
    };
  }

  insideShop(x: number, z: number, pad = 0): boolean {
    return inInterior(x, z, this.interiors, pad);
  }

  private foliageFrontOnly(): number {
    let bad = 0;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh) return;
      if (mesh.geometry?.type !== 'PlaneGeometry') return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if ((mat as THREE.Material).side !== THREE.DoubleSide) bad += 1;
      }
    });
    return bad;
  }

  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private windowPlane = new THREE.PlaneGeometry(0.55, 0.85);
  private windowLit = new THREE.MeshStandardMaterial({
    color: 0xffc878,
    emissive: 0xff9a3c,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  private windowDark = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.3, metalness: 0.4 });
  private windowBoarded = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.95 });

  mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const key = JSON.stringify([color, extras]);
    const hit = this.matCache.get(key);
    if (hit) return hit;
    const created = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.08, ...extras });
    this.matCache.set(key, created);
    return created;
  }

  addBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    collide = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.unitBox, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = Math.max(w, h, d) >= 0.7;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (collide) {
      this.colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
      });
    }
    return mesh;
  }

  private buildSky(): void {
    this.scene.background = new THREE.Color(0x0b1018);
    this.scene.fog = new THREE.FogExp2(0x10141c, 0.012);

    const hemi = new THREE.HemisphereLight(0x8aa0c4, 0x3a2818, 0.95);
    this.scene.add(hemi);

    const moon = new THREE.DirectionalLight(0xb8c8e8, 0.55);
    this.moon = moon;
    moon.position.set(-20, 40, -10);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.near = 1;
    moon.shadow.camera.far = 90;
    moon.shadow.camera.left = -50;
    moon.shadow.camera.right = 50;
    moon.shadow.camera.top = 50;
    moon.shadow.camera.bottom = -50;
    this.scene.add(moon);

    const stars = new THREE.BufferGeometry();
    const count = 400;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 180;
      pos[i * 3 + 1] = 30 + Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    stars.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(
      new THREE.Points(
        stars,
        new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.18, transparent: true, opacity: 0.7 }),
      ),
    );
  }

  private buildGround(): void {
    const sidewalk = this.mat(0x454850, { roughness: 0.7 });
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), sidewalk);
    sw.rotation.x = -Math.PI / 2;
    sw.position.y = 0.01;
    sw.receiveShadow = true;
    this.scene.add(sw);

    for (let i = 0; i < 18; i++) {
      const r = 0.6 + Math.random() * 1.4;
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(r, 12),
        this.mat(0x0c1016, { roughness: 0.12, metalness: 0.55 }),
      );
      puddle.rotation.x = -Math.PI / 2;
      const px = (Math.random() - 0.5) * 70;
      const pz = (Math.random() - 0.5) * 70;
      if (this.insideShop(px, pz, r)) continue;
      puddle.position.set(px, 0.03, pz);
      this.scene.add(puddle);
    }
  }

  private buildStreets(): void {
    const road = this.mat(0x1c2026, { roughness: 0.32, metalness: 0.22, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(96, 10), road);
    ew.rotation.x = -Math.PI / 2;
    ew.position.y = 0.04;
    ew.receiveShadow = true;
    this.scene.add(ew);

    const ns = new THREE.Mesh(new THREE.PlaneGeometry(10, 96), road);
    ns.rotation.x = -Math.PI / 2;
    ns.position.y = 0.042;
    ns.receiveShadow = true;
    this.scene.add(ns);

    const south = new THREE.Mesh(new THREE.PlaneGeometry(96, 8), road);
    south.rotation.x = -Math.PI / 2;
    south.position.set(0, 0.041, 32);
    south.receiveShadow = true;
    this.scene.add(south);

    const dashMat = new THREE.MeshBasicMaterial({ color: 0xc9b56a });
    for (let x = -44; x <= 44; x += 4) {
      if (Math.abs(x) < 6) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.18), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.055, 0);
      this.scene.add(dash);
    }
    for (let z = -44; z <= 44; z += 4) {
      if (Math.abs(z) < 6) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.6), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.056, z);
      this.scene.add(dash);
    }
  }

  private buildingMat(seed: number): THREE.MeshStandardMaterial {
    const palette = [0x7a4336, 0x6a3a30, 0x8a5240, 0x5c342c, 0x734838, 0x62382e];
    // Unique per shell so camera fade can change one building without tinting the rest.
    return new THREE.MeshStandardMaterial({
      color: palette[seed % palette.length]!,
      roughness: 0.92,
      metalness: 0.08,
    });
  }

  private addWindows(x: number, z: number, w: number, d: number, h: number, seed: number): void {
    const lit = this.windowLit;
    const dark = this.windowDark;
    const boarded = this.windowBoarded;
    const faces: Array<{ nx: number; nz: number; span: number }> = [
      { nx: 0, nz: 1, span: w },
      { nx: 0, nz: -1, span: w },
      { nx: 1, nz: 0, span: d },
      { nx: -1, nz: 0, span: d },
    ];
    let n = seed;
    for (const face of faces) {
      const cols = Math.max(2, Math.floor(face.span / 2.2));
      const rows = Math.max(2, Math.floor(h / 2.4));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          n = (n * 1103515245 + 12345) >>> 0;
          const roll = n % 10;
          const mat = roll < 3 ? lit : roll < 7 ? dark : boarded;
          const along = -face.span / 2 + 1.1 + c * ((face.span - 1.6) / Math.max(1, cols - 1 || 1));
          const y = 1.6 + r * 2.2;
          if (y > h - 0.8) continue;
          const win = new THREE.Mesh(this.windowPlane, mat);
          win.userData.fadeX = x;
          win.userData.fadeZ = z;
          win.userData.fadeR = Math.max(w, d) * 0.55;
          win.userData.occluder = true;
          this.occluders.push(win);
          if (face.nz !== 0) {
            win.position.set(x + along, y, z + face.nz * (d / 2 + 0.02));
            if (face.nz < 0) win.rotation.y = Math.PI;
          } else {
            win.position.set(x + face.nx * (w / 2 + 0.02), y, z + along);
            win.rotation.y = face.nx > 0 ? Math.PI / 2 : -Math.PI / 2;
          }
          this.scene.add(win);
        }
      }
    }
  }

  private addBuilding(x: number, z: number, w: number, d: number, h: number, seed: number): void {
    this.buildings.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: 0, maxY: h });
    const shell = this.addBox(x, h / 2, z, w, h, d, this.buildingMat(seed));
    shell.userData.fadeX = x;
    shell.userData.fadeZ = z;
    shell.userData.fadeR = Math.max(w, d) * 0.55;
    shell.userData.occluder = true;
    this.occluders.push(shell);
    this.addWindows(x, z, w, d, h, seed);
    const roof = this.addBox(x, h + 0.12, z, w + 0.3, 0.24, d + 0.3, this.mat(0x1c1e22), false);
    roof.castShadow = true;
    roof.userData.fadeX = x;
    roof.userData.fadeZ = z;
    roof.userData.fadeR = Math.max(w, d) * 0.55;
    roof.userData.occluder = true;
    this.occluders.push(roof);
    if (seed % 3 === 0) {
      const top = this.addBox(x + w * 0.2, h + 1.1, z - d * 0.15, 1.2, 1.8, 1.2, this.mat(0x2a2c30), false);
      top.userData.fadeX = x;
      top.userData.fadeZ = z;
      top.userData.fadeR = Math.max(w, d) * 0.55;
      top.userData.occluder = true;
      this.occluders.push(top);
    }
  }

  private buildBuildings(): void {
    for (const [x, z, w, d, h, seed] of BUILDING_BLOCKS) this.addBuilding(x, z, w, d, h, seed);

    // Fire escape on one two-flat
    const esc = this.mat(0x3a3a3a, { metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 5; i++) {
      this.addBox(-14.2, 1.4 + i * 1.8, -13.6, 1.6, 0.12, 2.2, esc, false);
    }
  }

  private buildAlley(): void {
    const alley = this.mat(0x14161a, { roughness: 0.45, metalness: 0.12 });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(5, 40), alley);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(18, 0.025, 0);
    this.scene.add(strip);

    const fence = this.mat(0x4a4e52, { metalness: 0.55, roughness: 0.45 });
    for (let z = -18; z <= 18; z += 1.4) {
      this.addBox(15.4, 1.1, z, 0.08, 2.2, 0.08, fence, false);
    }
    this.addBox(15.4, 2.15, 0, 0.06, 0.06, 38, fence, false);
    this.addBox(15.4, 0.4, 0, 0.06, 0.06, 38, fence, false);
    // Solid fence runs north and south of the street gap so the alley stays reachable.
    this.colliders.push({ minX: 15.15, maxX: 15.65, minZ: -19, maxZ: -5.2, minY: 0, maxY: 2.2 });
    this.colliders.push({ minX: 15.15, maxX: 15.65, minZ: 5.2, maxZ: 19, minY: 0, maxY: 2.2 });

    this.addBox(18.5, 0.55, -8, 1.1, 1.1, 1.1, this.mat(0x2a4a32), true);
    this.addBox(18.7, 0.4, -6.6, 0.8, 0.8, 0.8, this.mat(0x3a2a22), true);
    this.addBox(18.6, 0.7, 9, 1.3, 1.4, 1.0, this.mat(0x33383c, { metalness: 0.4 }), true);
  }

  private buildPark(): void {
    const dirt = this.mat(0x2a2418, { roughness: 0.95 });
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), dirt);
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(28, 0.03, -32);
    this.scene.add(lot);

    const court = this.mat(0x3a2a22, { roughness: 0.7 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), court);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(28, 0.04, -32);
    this.scene.add(pad);

    const hoop = this.mat(0x888888, { metalness: 0.7, roughness: 0.3 });
    this.addBox(28, 1.6, -36.2, 0.28, 3.2, 0.28, hoop, true);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 16), hoop);
    rim.position.set(28, 3.05, -35.7);
    rim.rotation.x = Math.PI / 2;
    this.scene.add(rim);
    this.addBox(28, 3.4, -36.3, 1.4, 0.9, 0.08, this.mat(0xdddddd), false);

    const dead = this.mat(0x2a2218);
    this.addBox(22, 1.4, -28, 0.3, 2.8, 0.3, dead, true);
    this.addBox(34, 1.1, -26, 0.25, 2.2, 0.25, dead, true);
  }

  private buildScrapyard(): void {
    const yard = this.mat(0x2a241c, { roughness: 0.9 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), yard);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(-32, 0.03, 32);
    this.scene.add(pad);

    const rust = this.mat(0x6a3a22, { metalness: 0.35, roughness: 0.7 });
    this.addBox(-36, 0.7, 36, 3.2, 1.4, 1.6, rust, true);
    this.addBox(-28, 0.5, 36, 2.4, 1.0, 1.4, this.mat(0x3a4048, { metalness: 0.5 }), true);
    this.addBox(-34, 0.9, 28, 1.8, 1.8, 1.8, rust, true);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.2),
      new THREE.MeshStandardMaterial({
        color: 0x111111,
        emissive: 0xff6a1a,
        emissiveIntensity: 0.7,
      }),
    );
    sign.position.set(-32, 2.6, 24.2);
    sign.rotation.y = Math.PI;
    sign.userData.dynamic = true;
    this.scene.add(sign);

    const post = this.mat(0x333333, { metalness: 0.5 });
    this.addBox(-33.6, 1.3, 24.2, 0.12, 2.6, 0.12, post, false);
    this.addBox(-30.4, 1.3, 24.2, 0.12, 2.6, 0.12, post, false);

    this.interactables.push({
      id: 'scrapyard',
      kind: 'scrapyard',
      mesh: sign,
      x: -32,
      z: 26,
    });
  }

  private buildVacantLot(): void {
    const weeds = this.mat(0x24301c, { roughness: 1 });
    // Grass sits north of the parked car, off the EW street, walls, and the car AABB.
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(5.7, 1.55), weeds);
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(24.42, 0.03, 9.32);
    this.scene.add(lot);

    const carBody = this.mat(0x3a2820, { metalness: 0.4, roughness: 0.65 });
    this.addBox(26.8, 0.55, 7.35, 3.6, 0.9, 1.6, carBody, true);
    this.addBox(26.8, 1.15, 7.35, 2.2, 0.6, 1.5, this.mat(0x1a1c20, { metalness: 0.3 }), true);
    this.addBox(25.2, 0.28, 8.05, 0.5, 0.5, 0.18, this.mat(0x111111), false);
    this.addBox(28.4, 0.28, 8.05, 0.5, 0.5, 0.18, this.mat(0x111111), false);
  }

  private buildCornerStore(): void {
    this.addBuilding(10, 10, 8, 8, 5.5, 21);
    const neon = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.7),
      new THREE.MeshStandardMaterial({
        color: 0x220008,
        emissive: 0xff2d55,
        emissiveIntensity: 1.4,
      }),
    );
    neon.position.set(10, 4.4, 5.95);
    neon.rotation.y = Math.PI;
    neon.userData.dynamic = true;
    this.scene.add(neon);

    const liquor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.45),
      new THREE.MeshStandardMaterial({
        color: 0x001018,
        emissive: 0x39d0ff,
        emissiveIntensity: 1.1,
      }),
    );
    liquor.position.set(10, 3.6, 5.95);
    liquor.rotation.y = Math.PI;
    this.scene.add(liquor);

    const neonLight = new THREE.PointLight(0xff2d55, 6, 12, 2);
    neonLight.position.set(10, 4.2, 5.2);
    this.scene.add(neonLight);
    this.extraLights.push(neonLight);

    this.interactables.push({
      id: 'store',
      kind: 'store',
      mesh: neon,
      x: 10,
      z: 5.2,
    });
  }

  private buildLTrack(): void {
    const steel = this.mat(0x3a4048, { metalness: 0.65, roughness: 0.4 });
    for (let x = -46; x <= 46; x += 8) {
      this.addBox(x, 4.2, -40, 0.45, 8.4, 0.45, steel, true);
    }
    this.addBox(0, 8.3, -40, 96, 0.35, 3.2, steel, false);
    this.addBox(0, 8.55, -41.3, 96, 0.12, 0.12, steel, false);
    this.addBox(0, 8.55, -38.7, 96, 0.12, 0.12, steel, false);

    const train = new THREE.Group();
    const carMat = this.mat(0x6a7078, { metalness: 0.4, roughness: 0.45 });
    for (let i = 0; i < 3; i++) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 2.4), carMat);
      car.position.set(i * 6.6, 0, 0);
      car.castShadow = true;
      train.add(car);
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffe0a0,
        emissive: 0xffc070,
        emissiveIntensity: 0.8,
      });
      const win = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.7), winMat);
      // Sit the pane on the city-facing car wall so it reads as a window, not a floating slab.
      win.position.set(i * 6.6, 0.2, 1.205);
      train.add(win);
      const farWin = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.7), winMat);
      farWin.position.set(i * 6.6, 0.2, -1.205);
      farWin.rotation.y = Math.PI;
      train.add(farWin);
    }
    train.position.set(-50, 9.6, -40);
    train.userData.dynamic = true;
    train.updateMatrixWorld(true);
    const trainMeshes: THREE.Mesh[] = [];
    train.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) trainMeshes.push(mesh);
    });
    const trainInverse = new THREE.Matrix4().copy(train.matrixWorld).invert();
    const bakedTrain = mergeMeshes(trainMeshes, (mesh) => {
      mesh.updateMatrixWorld(true);
      return new THREE.Matrix4().multiplyMatrices(trainInverse, mesh.matrixWorld);
    });
    for (const mesh of trainMeshes) mesh.parent?.remove(mesh);
    for (const mesh of bakedTrain) train.add(mesh);
    this.scene.add(train);
    this.train = train;
  }

  private buildProps(): void {
    const hydrant = this.mat(0x8a1a1a, { metalness: 0.3, roughness: 0.5 });
    this.addBox(-6.2, 0.4, 6.2, 0.4, 0.8, 0.4, hydrant, true);

    const bench = this.mat(0x3a2a1c);
    this.addBox(8.4, 0.4, -6.4, 1.8, 0.15, 0.5, bench, true);

    // Burned car on main street edge
    this.addBox(-12, 0.5, 6.4, 3.4, 0.85, 1.5, this.mat(0x2a221c, { metalness: 0.35 }), true);

    // Trash bags
    const bag = this.mat(0x1a1c18);
    this.addBox(16.5, 0.35, 4, 0.7, 0.7, 0.7, bag, true);
    this.addBox(17.2, 0.3, 4.5, 0.55, 0.55, 0.55, bag, true);

    // Low curbs and a hoppable rail. Buildings stay taller than a jump.
    const curb = this.mat(0x5a5e66, { roughness: 0.85 });
    this.addBox(0, 0.09, 5.15, 16, 0.18, 0.32, curb, true);
    this.addBox(0, 0.09, -5.15, 16, 0.18, 0.32, curb, true);
    const rail = this.mat(0x6a7078, { metalness: 0.45, roughness: 0.4 });
    this.addBox(4.2, 0.48, -2.4, 3.2, 0.96, 0.42, rail, true);
    this.addBox(2.7, 0.55, -2.4, 0.08, 1.1, 0.08, rail, false);
    this.addBox(5.7, 0.55, -2.4, 0.08, 1.1, 0.08, rail, false);
  }

  private pickupMesh(color: number, glow = false): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.28, 0.45),
      new THREE.MeshStandardMaterial({
        color,
        emissive: glow ? color : 0x000000,
        emissiveIntensity: glow ? 0.6 : 0,
        metalness: 0.4,
        roughness: 0.45,
      }),
    );
    mesh.castShadow = true;
    return mesh;
  }

  private buildPickups(): void {
    SCRAP_SPOTS.forEach(([x, z], i) => {
      const mesh = this.pickupMesh(0x8a6a3a, false);
      mesh.position.set(x, 0.2, z);
      mesh.userData.dynamic = true;
      this.scene.add(mesh);
      this.interactables.push({ id: `scrap-${i}`, kind: 'scrap', mesh, x, z });
    });

    for (const [id, x, y, z] of WEAPON_SPOTS) {
      const colors: Record<WeaponId, number> = {
        fists: 0xffffff,
        bat: 0x6a4a28,
        pipe: 0x8a8a8a,
        knife: 0xc0c4c8,
        pistol: 0x2a2a2a,
        shotgun: 0x3a2a1c,
        smg: 0x2a3034,
      };
      const mesh = this.pickupMesh(colors[id], true);
      mesh.position.set(x, y, z);
      mesh.userData.dynamic = true;
      this.scene.add(mesh);
      this.interactables.push({ id: `wep-${id}`, kind: 'weapon', mesh, x, z, weapon: id });
    }

    CASH_SPOTS.forEach(([x, z, cash], i) => {
      const mesh = this.pickupMesh(0x3d8a4a, true);
      mesh.position.set(x, 0.18, z);
      mesh.userData.dynamic = true;
      this.scene.add(mesh);
      this.interactables.push({ id: `cash-${i}`, kind: 'cash', mesh, x, z, cash });
    });

    const stash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 0.35, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.9 }),
    );
    stash.position.set(STASH_SPOT.x, 0.18, STASH_SPOT.z);
    stash.visible = false;
    stash.userData.dynamic = true;
    this.scene.add(stash);
    this.stashMarker = stash;
    this.interactables.push({
      id: 'stash',
      kind: 'stash',
      mesh: stash,
      x: STASH_SPOT.x,
      z: STASH_SPOT.z,
    });
  }

  private buildLights(): void {
    const poleMat = this.mat(0x2a2c30, { metalness: 0.5, roughness: 0.45 });
    const spots: Array<[number, number]> = [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
      [-24, 6],
      [24, -6],
      [0, 28],
      [-28, 28],
      [28, 28],
      [18, -18],
      [-18, 18],
      [0, -28],
    ];
    for (const [x, z] of spots) {
      this.addBox(x, 2.6, z, 0.14, 5.2, 0.14, poleMat, true);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffd8a0,
          emissive: 0xffb347,
          emissiveIntensity: 1.6,
        }),
      );
      bulb.position.set(x, 5.15, z);
      bulb.userData.dynamic = true;
      this.scene.add(bulb);
      const light = new THREE.PointLight(0xffb347, 38, 30, 1.45);
      light.position.set(x, 5.0, z);
      light.castShadow = false;
      this.scene.add(light);
      this.lights.push({ light, bulb, base: 38, flicker: Math.random() * Math.PI * 2 });
    }
  }

  setStashVisible(on: boolean): void {
    if (this.stashMarker) this.stashMarker.visible = on;
  }

  setScrapGlow(on: boolean): void {
    for (const it of this.interactables) {
      if (it.kind !== 'scrap' || it.taken) continue;
      const mesh = it.mesh as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissive = new THREE.Color(on ? 0xffaa44 : 0x000000);
      mat.emissiveIntensity = on ? 0.7 : 0;
    }
  }

  private dressStreet(): void {
    // Mid-rise courtyard blocks, photo-2 style, north-east of the park.
    this.addBuilding(48, -42, 8, 10, 14, 31);
    this.addBox(38.2, 0.7, -20.2, 0.32, 1.4, 6.2, this.mat(0x1a1a1a, { metalness: 0.5 }), true);

    const courtLight = new THREE.PointLight(0xffc080, 24, 26, 1.45);
    courtLight.position.set(34, 4.5, -24);
    this.scene.add(courtLight);
    this.extraLights.push(courtLight);

    // Guard booth and gate arm at the courtyard mouth.
    this.addBox(30.5, 1.1, -20.5, 1.6, 2.2, 1.6, this.mat(0x3a4048), true);
    const arm = this.addBox(32.4, 1.15, -20.5, 3.2, 0.12, 0.12, this.mat(0xd8d0c0), false);
    arm.rotation.z = -0.15;
    this.addBox(30.5, 2.35, -20.5, 1.8, 0.2, 1.8, this.mat(0x22262c), false);

    // Ghost ads and shop signs on the west brick row.
    this.wallSign(-13.92, 3.4, -22, 'SELL  BUY  LOANS', 0xf0e2b0, 0x3a2010, Math.PI / 2);
    this.wallSign(-13.92, 2.2, -18.5, 'PAWN', 0xffe08a, 0x5a1010, Math.PI / 2);
    this.wallSign(13.92, 3.6, -22, 'HOTEL', 0xfff2c8, 0x1a2840, -Math.PI / 2);
    this.neonSign(10, 5.1, 5.7, 'PAYDAY', 0x39ff88);

    // Awnings, AC units, fire-escape clutter.
    this.addBox(-14.4, 2.5, -8, 0.8, 0.08, 3.2, this.mat(0x6a2030), false);
    this.addBox(14.4, 2.5, -8, 0.8, 0.08, 3.2, this.mat(0x204060), false);
    for (const [x, z] of [
      [-13.6, -20],
      [-13.6, -16],
      [13.6, -18],
      [13.6, 12],
      [-20, 13.6],
    ] as Array<[number, number]>) {
      this.addBox(x, 2.4, z, 0.7, 0.55, 0.45, this.mat(0x8a9098, { metalness: 0.4 }), false);
    }

    // Parked and busted cars.
    this.parkedCar(-8, 6.6, 0x2a3038, false);
    this.parkedCar(6, -6.5, 0x4a2020, false);
    this.parkedCar(36, -22, 0x2a2a28, true);
    this.parkedCar(46, -16, 0x3a3428, false);
    this.parkedCar(-2, -34, 0x3a2820, true);

    // Dumpsters, carts, mattresses, bags, snow, carts.
    this.addBox(5.5, 0.7, 9.5, 1.6, 1.3, 1.1, this.mat(0x2a4a32), true);
    this.addBox(16.8, 0.7, -4, 1.6, 1.3, 1.1, this.mat(0x2a4a32), true);
    this.addBox(17.4, 1.45, -4, 1.2, 0.3, 0.8, this.mat(0x3a5a40), false);
    this.shoppingCart(4.5, 8.2);
    this.shoppingCart(-11, 14);
    this.addBox(-6, 0.18, 16, 1.8, 0.28, 1.1, this.mat(0x6a5a48), false);
    this.addBox(19.2, 0.35, 6, 0.7, 0.7, 0.7, this.mat(0x1a1c18), true);
    this.addBox(19.8, 0.28, 6.5, 0.55, 0.5, 0.55, this.mat(0x22241c), true);
    this.addBox(-3, 0.12, -7, 1.4, 0.22, 0.9, this.mat(0xc8c4b8, { roughness: 1 }), false);
    this.addBox(12, 0.1, 18, 1.6, 0.18, 1.1, this.mat(0xb8b4aa, { roughness: 1 }), false);
    this.addBox(33, 0.1, -24, 2.2, 0.16, 1.4, this.mat(0xc4c0b4, { roughness: 1 }), false);

    // Bare trees, fences, posters, graffiti plates, potholes.
    this.bareTree(24, -26);
    this.bareTree(36, -22);
    this.bareTree(-18, 24);
    this.wallSign(-22, 1.6, 5.92, 'TAG', 0xff4d8d, 0x1a1018, Math.PI);
    this.wallSign(12.08, 1.8, 14, 'OBK', 0x7dffb3, 0x101410, Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const litter = new THREE.Mesh(
        new THREE.PlaneGeometry(0.25 + Math.random() * 0.3, 0.18),
        this.mat(i % 2 ? 0xd8d0c0 : 0x3a3028, { roughness: 1 }),
      );
      litter.rotation.x = -Math.PI / 2;
      litter.rotation.z = Math.random() * Math.PI;
      const lx = (Math.random() - 0.5) * 60;
      const lz = (Math.random() - 0.5) * 60;
      if (this.insideShop(lx, lz)) continue;
      litter.position.set(lx, 0.04, lz);
      this.scene.add(litter);
    }
    for (let i = 0; i < 8; i++) {
      const hole = new THREE.Mesh(
        new THREE.CircleGeometry(0.35 + Math.random() * 0.4, 8),
        this.mat(0x0c0e12, { roughness: 0.4 }),
      );
      hole.rotation.x = -Math.PI / 2;
      hole.position.set((Math.random() - 0.5) * 40, 0.035, (i % 2 === 0 ? 0 : 32) + (Math.random() - 0.5) * 2);
      this.scene.add(hole);
    }

    // Overhead wires and sneakers.
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
    for (const z of [-8, 8, 32]) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-20, 5.4, z),
        new THREE.Vector3(0, 4.8, z),
        new THREE.Vector3(20, 5.4, z),
      ]);
      this.scene.add(new THREE.Line(geo, wireMat));
    }
    this.addBox(0.2, 4.6, 8, 0.12, 0.18, 0.28, this.mat(0xf2f2f2), false);
    this.addBox(-0.1, 4.5, 8.1, 0.12, 0.18, 0.28, this.mat(0x222222), false);

    // Pigeons cluster on the north sidewalk, peck, and scatter when sprinted through.
    this.buildPigeons();
    this.steam = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xc8d0d8, transparent: true, opacity: 0.28, roughness: 1 }),
    );
    this.steam.position.set(2.2, 0.5, -2);
    this.steam.name = 'steam';
    this.steam.userData.dynamic = true;
    this.scene.add(this.steam);
  }

  private buildPigeons(): void {
    const homes = PIGEON_HOMES;
    const bodyGeo = new THREE.SphereGeometry(0.09, 6, 5);
    const headGeo = new THREE.SphereGeometry(0.045, 5, 4);
    const bodyMat = this.mat(0x6a6e74, { roughness: 0.9 });
    const headMat = this.mat(0x4a4e56, { roughness: 0.85 });
    this.pigeonBodies = new THREE.InstancedMesh(bodyGeo, bodyMat, homes.length);
    this.pigeonHeads = new THREE.InstancedMesh(headGeo, headMat, homes.length);
    this.pigeonBodies.castShadow = false;
    this.pigeonHeads.castShadow = false;
    this.scene.add(this.pigeonBodies);
    this.scene.add(this.pigeonHeads);
    homes.forEach(([x, z], i) => {
      this.pigeons.push({
        x,
        z,
        homeX: x,
        homeZ: z,
        yaw: Math.random() * Math.PI * 2,
        phase: Math.random() * 8,
        scatter: 0,
        vx: 0,
        vz: 0,
        returning: false,
      });
      this.writePigeon(i, 0);
    });
    this.pigeonBodies.instanceMatrix.needsUpdate = true;
    this.pigeonHeads.instanceMatrix.needsUpdate = true;
    this.pigeonBodies.computeBoundingSphere();
    this.pigeonHeads.computeBoundingSphere();
  }

  private writePigeon(i: number, time: number): void {
    const bird = this.pigeons[i]!;
    const peck = bird.scatter > 0 ? 0.08 : Math.max(0, Math.sin(time * 7 + bird.phase)) * 0.035;
    const hop = bird.scatter > 0 ? 0.18 + Math.abs(Math.sin(time * 16 + bird.phase)) * 0.12 : 0;
    this.pigeonDummy.position.set(bird.x, 0.11 + hop - peck * 0.4, bird.z);
    this.pigeonDummy.rotation.set(peck, bird.yaw, 0);
    this.pigeonDummy.scale.set(1.15, 0.78, 1.35);
    this.pigeonDummy.updateMatrix();
    this.pigeonBodies!.setMatrixAt(i, this.pigeonDummy.matrix);
    this.pigeonDummy.position.set(
      bird.x + Math.sin(bird.yaw) * 0.1,
      0.18 + hop - peck,
      bird.z + Math.cos(bird.yaw) * 0.1,
    );
    this.pigeonDummy.scale.set(1, 1, 1);
    this.pigeonDummy.updateMatrix();
    this.pigeonHeads!.setMatrixAt(i, this.pigeonDummy.matrix);
  }

  private stepPigeons(dt: number, time: number, playerX: number, playerZ: number, sprinting: boolean): void {
    if (!this.pigeonBodies || !this.pigeonHeads) return;
    for (let i = 0; i < this.pigeons.length; i++) {
      const bird = this.pigeons[i]!;
      const dist = Math.hypot(playerX - bird.x, playerZ - bird.z);
      if (bird.scatter <= 0 && dist < (sprinting ? 4.6 : 1.7)) {
        const awayX = bird.x - playerX;
        const awayZ = bird.z - playerZ;
        const len = Math.hypot(awayX, awayZ) || 1;
        bird.vx = (awayX / len) * (sprinting ? 5.4 : 3.2) + (Math.random() - 0.5) * 1.4;
        bird.vz = (awayZ / len) * (sprinting ? 5.4 : 3.2) + (Math.random() - 0.5) * 1.4;
        bird.scatter = 1.4 + Math.random() * 0.6;
        bird.yaw = Math.atan2(bird.vx, bird.vz);
      }
      if (bird.scatter > 0) {
        bird.scatter -= dt;
        bird.returning = false;
        const nextX = bird.x + bird.vx * dt;
        const nextZ = bird.z + bird.vz * dt;
        const resolved = resolveWorld(nextX, nextZ, 0.12, this.colliders, this.bounds);
        if (Math.hypot(resolved.x - nextX, resolved.z - nextZ) > 0.001) {
          bird.vx *= -0.4;
          bird.vz *= -0.4;
        }
        bird.x = resolved.x;
        bird.z = resolved.z;
        bird.vx *= 0.98;
        bird.vz *= 0.98;
        if (bird.scatter <= 0) bird.returning = true;
      } else if (bird.returning) {
        const dx = bird.homeX - bird.x;
        const dz = bird.homeZ - bird.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          bird.x = bird.homeX;
          bird.z = bird.homeZ;
          bird.vx = 0;
          bird.vz = 0;
          bird.returning = false;
        } else {
          const step = Math.min(dist, 3.4 * dt);
          const nextX = bird.x + (dx / dist) * step;
          const nextZ = bird.z + (dz / dist) * step;
          const resolved = resolveWorld(nextX, nextZ, 0.12, this.colliders, this.bounds);
          bird.x = resolved.x;
          bird.z = resolved.z;
          bird.yaw = Math.atan2(dx, dz);
        }
      } else {
        bird.yaw += Math.sin(time * 1.4 + bird.phase) * dt * 0.8;
      }
      this.writePigeon(i, time);
    }
    this.pigeonBodies.instanceMatrix.needsUpdate = true;
    this.pigeonHeads.instanceMatrix.needsUpdate = true;
    this.pigeonBodies.computeBoundingSphere();
    this.pigeonHeads.computeBoundingSphere();
  }

  private textTexture(label: string, fg: string, bg: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = fg;
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 256, 68);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private wallSign(x: number, y: number, z: number, label: string, fg: number, bg: number, rotY: number): void {
    const fgHex = `#${fg.toString(16).padStart(6, '0')}`;
    const bgHex = `#${bg.toString(16).padStart(6, '0')}`;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.0),
      new THREE.MeshStandardMaterial({
        map: this.textTexture(label, fgHex, bgHex),
        emissive: fg,
        emissiveIntensity: 0.12,
        roughness: 0.85,
      }),
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    this.scene.add(sign);
  }

  private neonSign(x: number, y: number, z: number, label: string, color: number): void {
    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.5),
      new THREE.MeshStandardMaterial({
        map: this.textTexture(label, hex, '#041008'),
        emissive: color,
        emissiveIntensity: 0.85,
      }),
    );
    sign.position.set(x, y, z);
    sign.rotation.y = Math.PI;
    this.scene.add(sign);
  }

  private parkedCar(x: number, z: number, color: number, busted: boolean): void {
    this.addBox(x, 0.45, z, 3.2, 0.7, 1.45, this.mat(color, { metalness: 0.35, roughness: 0.55 }), true);
    this.addBox(x, 0.95, z, 1.8, 0.5, 1.35, this.mat(busted ? 0x1a1c20 : 0x243040, { metalness: 0.3 }), true);
    if (busted) this.addBox(x + 1.2, 0.7, z, 0.4, 0.2, 1.2, this.mat(0x1a120c), false);
  }

  private shoppingCart(x: number, z: number): void {
    const metal = this.mat(0x9aa0a6, { metalness: 0.7, roughness: 0.35 });
    this.addBox(x, 0.45, z, 0.7, 0.45, 0.45, metal, true);
    this.addBox(x, 0.15, z + 0.2, 0.08, 0.3, 0.08, metal, false);
    this.addBox(x, 0.15, z - 0.2, 0.08, 0.3, 0.08, metal, false);
  }

  private bareTree(x: number, z: number): void {
    this.addBox(x, 1.3, z, 0.22, 2.6, 0.22, this.mat(0x3a2a1c), true);
    this.addBox(x + 0.4, 2.3, z, 0.9, 0.08, 0.08, this.mat(0x3a2a1c), false);
    this.addBox(x - 0.3, 2.6, z + 0.2, 0.08, 0.08, 0.8, this.mat(0x3a2a1c), false);
  }

  setQuality(mode: GfxMode): void {
    this.gfxMode = mode;
    const shadows = mode === 'full';
    if (this.moon) this.moon.castShadow = shadows;
    this.lights.forEach((sl, i) => {
      const on = mode === 'full' ? true : mode === 'low' ? i % 2 === 0 : i % 3 === 0;
      sl.light.visible = on;
      sl.light.intensity = on ? sl.base : 0;
    });
    this.extraLights.forEach((light, i) => {
      light.visible = mode === 'full' || (mode === 'low' && i === 0);
    });
    this.cullShopLights(this.fadeCam.playerX, this.fadeCam.playerZ);
  }

  private cullShopLights(px: number, pz: number): void {
    for (const light of this.shopLights) {
      light.visible = Math.hypot(light.position.x - px, light.position.z - pz) < 18;
    }
    if (this.barberNeon) {
      const near = Math.hypot(px - 38.05, pz - 43.85) < 16;
      this.barberNeon.visible = near && this.gfxMode === 'full';
    }
  }

  private isProtected(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData.dynamic || cur.userData.occluder) return true;
      cur = cur.parent;
    }
    return false;
  }

  private batchStaticWorld(): void {
    this.scene.updateMatrixWorld(true);
    this.batchOccluders();

    const staticMeshes: THREE.Mesh[] = [];
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      if (this.isProtected(mesh)) return;
      if (Array.isArray(mesh.material)) return;
      staticMeshes.push(mesh);
    });
    if (staticMeshes.length < 2) return;

    const chunks = new Map<string, THREE.Mesh[]>();
    for (const mesh of staticMeshes) {
      const cx = Math.floor(mesh.position.x / 48);
      const cz = Math.floor(mesh.position.z / 48);
      const key = `${cx}:${cz}`;
      const list = chunks.get(key) ?? [];
      list.push(mesh);
      chunks.set(key, list);
    }
    for (const list of chunks.values()) {
      const merged = mergeMeshes(list, (mesh) => mesh.matrixWorld);
      for (const mesh of list) mesh.parent?.remove(mesh);
      for (const mesh of merged) {
        mesh.userData.batched = true;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      }
    }
  }

  private batchOccluders(): void {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const mesh of this.occluders) {
      const fx = (mesh.userData.fadeX as number | undefined) ?? mesh.position.x;
      const fz = (mesh.userData.fadeZ as number | undefined) ?? mesh.position.z;
      const key = `${fx.toFixed(2)}:${fz.toFixed(2)}`;
      const list = groups.get(key) ?? [];
      list.push(mesh);
      groups.set(key, list);
    }

    const next: THREE.Mesh[] = [];
    for (const meshes of groups.values()) {
      const fadeX = (meshes[0]!.userData.fadeX as number | undefined) ?? meshes[0]!.position.x;
      const fadeZ = (meshes[0]!.userData.fadeZ as number | undefined) ?? meshes[0]!.position.z;
      const fadeR = (meshes[0]!.userData.fadeR as number | undefined) ?? 4;
      const solidCeiling = meshes.some((mesh) => mesh.userData.solidCeiling === true);
      const merged = mergeMeshes(meshes, (mesh) => mesh.matrixWorld);
      for (const mesh of meshes) mesh.parent?.remove(mesh);
      const emissive: THREE.Mesh[] = [];
      const flat: THREE.Mesh[] = [];
      for (const mesh of merged) {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat.emissive && mat.emissive.getHex() !== 0) emissive.push(mesh);
        else flat.push(mesh);
      }
      const baked = bakeMeshesVertexColored(flat, () => new THREE.Matrix4());
      const kept = baked ? [baked, ...emissive] : [...flat, ...emissive];
      if (baked) {
        for (const mesh of flat) {
          if (mesh !== baked) mesh.geometry.dispose();
        }
      }
      for (const mesh of kept) {
        mesh.material = (mesh.material as THREE.Material).clone();
        mesh.userData.fadeX = fadeX;
        mesh.userData.fadeZ = fadeZ;
        mesh.userData.fadeR = fadeR;
        mesh.userData.occluder = true;
        mesh.userData.solidCeiling = solidCeiling;
        this.scene.add(mesh);
        next.push(mesh);
      }
    }
    this.occluders.length = 0;
    this.occluders.push(...next);
  }

  fadeFrom(camX: number, camY: number, camZ: number, playerX: number, playerZ: number): void {
    this.fadeCam = { camX, camY, camZ, playerX, playerZ };
  }

  syncTrapBulb(camX: number, camY: number, camZ: number, playerX: number, playerZ: number): void {
    if (!this.trapBulb) return;
    const inRoom = playerX > 38.4 && playerX < 45.8 && playerZ > -32.4 && playerZ < -24.0;
    const dist = Math.hypot(
      camX - this.trapBulb.position.x,
      camY - this.trapBulb.position.y,
      camZ - this.trapBulb.position.z,
    );
    this.trapBulb.scale.setScalar(inRoom ? 0.72 : 1);
    this.trapBulb.visible = inRoom || dist > 0.95;
  }

  ceilingState(): Array<{ solid: boolean; opacity: number; transparent: boolean }> {
    return this.occluders
      .filter((mesh) => mesh.userData.solidCeiling === true)
      .map((mesh) => {
        const mat = mesh.material as THREE.Material & { opacity: number; transparent: boolean };
        return { solid: true, opacity: mat.opacity, transparent: mat.transparent };
      });
  }

  trapBulbState(): { visible: boolean; x: number; y: number; z: number } | null {
    if (!this.trapBulb) return null;
    return {
      visible: this.trapBulb.visible,
      x: this.trapBulb.position.x,
      y: this.trapBulb.position.y,
      z: this.trapBulb.position.z,
    };
  }

  private fadeCam = { camX: 0, camY: 2.4, camZ: 8, playerX: 0, playerZ: 6 };

  private fadeOccluders(): void {
    const { camX, camY, camZ, playerX, playerZ } = this.fadeCam;
    for (const mesh of this.occluders) {
      const mat = mesh.material as THREE.Material & { opacity: number; transparent: boolean; depthWrite: boolean };
      if (mesh.userData.solidCeiling === true) {
        if (mat.transparent || mat.opacity !== 1 || !mat.depthWrite) mat.needsUpdate = true;
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        continue;
      }
      const ox = (mesh.userData.fadeX as number | undefined) ?? mesh.position.x;
      const oz = (mesh.userData.fadeZ as number | undefined) ?? mesh.position.z;
      const dx = ox - camX;
      const dz = oz - camZ;
      const half = (mesh.userData.fadeR as number | undefined) ?? Math.max(mesh.scale.x, mesh.scale.z) * 0.55;
      const nearCam = Math.hypot(dx, dz) < half + 1.4;
      const between =
        Math.min(camX, playerX) - half < ox &&
        ox < Math.max(camX, playerX) + half &&
        Math.min(camZ, playerZ) - half < oz &&
        oz < Math.max(camZ, playerZ) + half;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const roofBottom = mesh.geometry.boundingBox?.min.y ?? Number.POSITIVE_INFINITY;
      const underCeiling = camY < roofBottom - 0.02;
      const hide = nearCam && between && Math.hypot(camX - playerX, camZ - playerZ) < 3.2 && !underCeiling;
      if (mat.transparent !== hide) mat.needsUpdate = true;
      mat.transparent = hide;
      mat.opacity = hide ? 0.22 : 1;
      mat.depthWrite = !hide;
    }
  }

  spawnDrop(
    x: number,
    z: number,
    cash: number,
    colliders: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [],
    bounds: { min: number; max: number } = { min: -50, max: 50 },
  ): void {
    const placed = resolveWorld(x, z, 0.28, colliders, bounds);
    const mesh = this.pickupMesh(0xd4b45a, true);
    mesh.position.set(placed.x, 0.22, placed.z);
    mesh.userData.dynamic = true;
    this.scene.add(mesh);
    this.dropSeq += 1;
    this.interactables.push({ id: `drop-${this.dropSeq}`, kind: 'drop', mesh, x: placed.x, z: placed.z, cash });
  }

  clearDrops(): void {
    for (let i = this.interactables.length - 1; i >= 0; i--) {
      const it = this.interactables[i]!;
      if (it.kind !== 'drop') continue;
      this.scene.remove(it.mesh);
      const mesh = it.mesh as THREE.Mesh;
      if (!mesh.geometry?.userData?.shared) mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
      this.interactables.splice(i, 1);
    }
  }

  private buildGunShop(): void {
    const wall = this.mat(0x6a5648, { roughness: 0.9 });
    const floor = this.mat(0x3a322c, { roughness: 0.8 });
    const cx = 16.5;
    const cz = 23.5;
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 7.2), floor);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(cx, 0.06, cz);
    this.scene.add(floorMesh);

    // Hollow shop. Door gap faces the block.
    this.addBox(cx - 4.1, 1.7, cz, 0.28, 3.4, 7.4, wall);
    this.addBox(cx + 4.1, 1.7, cz, 0.28, 3.4, 7.4, wall);
    this.addBox(cx, 1.7, cz + 3.5, 8.4, 3.4, 0.28, wall);
    this.addBox(cx - 2.5, 1.7, cz - 3.5, 3.2, 3.4, 0.28, wall);
    this.addBox(cx + 2.5, 1.7, cz - 3.5, 3.2, 3.4, 0.28, wall);
    this.addBox(cx, 3.15, cz - 3.5, 1.8, 0.5, 0.28, wall);
    const roof = this.addBox(cx, 3.55, cz, 8.8, 0.22, 7.8, this.mat(0x1a1c20), false);
    roof.userData.fadeX = cx;
    roof.userData.fadeZ = cz;
    roof.userData.fadeR = 5.2;
    roof.userData.occluder = true;
    roof.userData.solidCeiling = true;
    this.occluders.push(roof);

    this.addBox(cx, 0.55, cz + 1.5, 3.4, 1.1, 0.7, this.mat(0x5a4030));
    const plate = this.addBox(cx, 2.85, cz - 3.62, 3.55, 0.72, 0.08, this.mat(0x070504), false);
    plate.userData.fadeX = cx;
    plate.userData.fadeZ = cz;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.55),
      new THREE.MeshBasicMaterial({
        map: this.textTexture('CLIP JOINT', '#ffd2a1', '#070504'),
        toneMapped: false,
      }),
    );
    sign.position.set(cx, 2.85, cz - 3.68);
    sign.rotation.y = Math.PI;
    sign.userData.dynamic = true;
    this.scene.add(sign);
    const lamp = new THREE.PointLight(0xffc090, 7.2, 7.2, 2.4);
    lamp.position.set(cx, 2.8, cz);
    this.scene.add(lamp);
    this.shopLights.push(lamp);
    this.interactables.push({ id: 'gunshop', kind: 'gunshop', mesh: sign, x: cx, z: cz + 0.6 });
    this.buildings.push({ minX: 12.2, maxX: 20.8, minZ: 19.8, maxZ: 27.2, minY: 0, maxY: 3.6 });
  }

  private buildWalkIns(): void {
    this.buildWalkIn({
      id: 'bodega',
      kind: 'bodega',
      cx: -42.2,
      cz: 22.4,
      door: 'east',
      wall: 0x6e6658,
      floor: 0x3e3a32,
      sign: 'OWL MART',
      fg: 0xffd27a,
      accent: 0xffb347,
    });
    this.buildWalkIn({
      id: 'traphouse',
      kind: 'traphouse',
      cx: 42.1,
      cz: -28.2,
      door: 'west',
      wall: 0x53483e,
      floor: 0x2a2420,
      sign: 'BACK ROOM',
      fg: 0xff6a4a,
      accent: 0xff3b2a,
    });
    this.buildWalkIn({
      id: 'barber',
      kind: 'barber',
      cx: 42.1,
      cz: 42.0,
      door: 'west',
      wall: 0x5a646c,
      floor: 0x3a4046,
      sign: 'FADE OR DIE',
      fg: 0x9ad7ff,
      accent: 0x4aa0d8,
    });
  }

  private buildWalkIn(spec: {
    id: string;
    kind: 'bodega' | 'traphouse' | 'barber';
    cx: number;
    cz: number;
    door: 'east' | 'west';
    wall: number;
    floor: number;
    sign: string;
    fg: number;
    accent: number;
  }): void {
    const { cx, cz } = spec;
    const wall = this.mat(spec.wall, { roughness: 0.92 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.2), this.mat(spec.floor, { roughness: 0.84 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.06, cz);
    this.scene.add(floor);

    const east = spec.door === 'east';
    const doorX = east ? cx + 3.5 : cx - 3.5;
    const backX = east ? cx - 3.5 : cx + 3.5;
    this.addBox(cx, 1.7, cz - 4.0, 7.2, 3.4, 0.28, wall);
    this.addBox(cx, 1.7, cz + 4.0, 7.2, 3.4, 0.28, wall);
    this.addBox(backX, 1.7, cz, 0.28, 3.4, 8.2, wall);
    this.addBox(doorX, 1.7, cz - 2.45, 0.28, 3.4, 3.1, wall);
    this.addBox(doorX, 1.7, cz + 2.45, 0.28, 3.4, 3.1, wall);
    this.addBox(doorX, 3.15, cz, 0.28, 0.5, 1.8, wall);
    const roof = this.addBox(cx, 3.55, cz, 7.6, 0.22, 8.6, this.mat(0x1a1c20), false);
    roof.userData.fadeX = cx;
    roof.userData.fadeZ = cz;
    roof.userData.fadeR = 5.2;
    roof.userData.occluder = true;
    roof.userData.solidCeiling = true;
    this.occluders.push(roof);

    const counterX = east ? cx - 1.5 : cx + 1.5;
    this.addBox(counterX, 0.55, cz, 0.7, 1.1, 3.2, this.mat(0x5a4030));
    this.addBox(backX + (east ? 0.2 : -0.2), 1.7, cz, 0.12, 1.6, 4.6, this.mat(0x3a4038), false);

    if (spec.kind === 'traphouse') {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffc090, emissive: 0xff8040, emissiveIntensity: 1.1 }),
      );
      bulb.position.set(cx, 3.22, cz);
      bulb.userData.dynamic = true;
      this.scene.add(bulb);
      this.trapBulb = bulb;
    }

    const signFg = spec.kind === 'barber' ? '#e8f7ff' : spec.kind === 'traphouse' ? '#ffd2c4' : '#fff4c8';
    const plate = this.addBox(
      doorX + (east ? 0.12 : -0.12),
      2.92,
      cz,
      0.08,
      0.92,
      3.7,
      this.mat(0x070504),
      false,
    );
    plate.userData.fadeX = cx;
    plate.userData.fadeZ = cz;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.55, 0.78),
      new THREE.MeshBasicMaterial({
        map: this.textTexture(spec.sign, signFg, '#070504'),
        toneMapped: false,
      }),
    );
    sign.position.set(doorX + (east ? 0.18 : -0.18), 2.92, cz);
    sign.rotation.y = east ? Math.PI / 2 : -Math.PI / 2;
    sign.userData.dynamic = true;
    this.scene.add(sign);
    const lamp = new THREE.PointLight(spec.accent, spec.kind === 'traphouse' ? 5.6 : 8.6, 7.2, 2.4);
    lamp.position.set(cx, spec.kind === 'traphouse' ? 3.15 : 2.7, cz);
    this.scene.add(lamp);
    this.shopLights.push(lamp);

    this.buildings.push({ minX: cx - 3.7, maxX: cx + 3.7, minZ: cz - 4.2, maxZ: cz + 4.2, minY: 0, maxY: 3.6 });
    // Customer-side edge so a crouch ray clears the counter collider.
    const promptX = east ? counterX + 0.7 : counterX - 0.7;
    this.interactables.push({ id: spec.id, kind: spec.kind, mesh: sign, x: promptX, z: cz });
  }

  private buildSkateboards(): void {
    for (const [x, z, id] of SKATE_SPOTS) {
      const board = new THREE.Group();
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.05, 0.82),
        this.mat(0xc45a2a, { roughness: 0.55 }),
      );
      board.add(deck);
      for (const wz of [-0.28, 0.28]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8),
          this.mat(0x1a1a1a),
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(0, -0.06, wz);
        board.add(wheel);
      }
      board.position.set(x, 0.16, z);
      board.userData.dynamic = true;
      board.updateMatrixWorld(true);
      const boardMeshes: THREE.Mesh[] = [];
      board.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) boardMeshes.push(mesh);
      });
      const boardInverse = new THREE.Matrix4().copy(board.matrixWorld).invert();
      const bakedBoard = mergeMeshes(boardMeshes, (mesh) => {
        mesh.updateMatrixWorld(true);
        return new THREE.Matrix4().multiplyMatrices(boardInverse, mesh.matrixWorld);
      });
      for (const mesh of boardMeshes) mesh.parent?.remove(mesh);
      for (const mesh of bakedBoard) board.add(mesh);
      this.scene.add(board);
      this.interactables.push({ id, kind: 'skate', mesh: board, x, z });
    }
  }

  update(dt: number, time: number, playerX = PLAYER_SPAWN.x, playerZ = PLAYER_SPAWN.z, sprinting = false): void {
    for (const sl of this.lights) {
      if (!sl.light.visible) continue;
      const n = Math.sin(time * 7 + sl.flicker) * Math.sin(time * 13.7 + sl.flicker * 2);
      const dip = n > 0.82 ? 0.25 : 1;
      sl.light.intensity = sl.base * dip * (0.92 + 0.08 * Math.sin(time * 3 + sl.flicker));
      const mat = sl.bulb.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.2 * dip;
    }
    if (this.train) {
      this.trainT += dt * 9;
      if (this.trainT > 120) this.trainT = -20;
      this.train.position.x = -55 + this.trainT;
    }
    for (const it of this.interactables) {
      if (it.taken) continue;
      if (it.kind === 'scrap' || it.kind === 'weapon' || it.kind === 'cash' || it.kind === 'skate' || it.kind === 'drop') {
        it.mesh.rotation.y += dt * 1.4;
        it.mesh.position.y = 0.22 + Math.sin(time * 2.4 + it.x) * 0.05;
      }
    }
    this.stepPigeons(dt, time, playerX, playerZ, sprinting);
    this.dress.update(time);
    this.cullShopLights(playerX, playerZ);
    this.fadeOccluders();
    if (this.steam) {
      this.steam.position.y = 0.45 + Math.sin(time * 1.6) * 0.15;
      this.steam.scale.setScalar(1 + Math.sin(time * 2.1) * 0.15);
    }
  }
}
