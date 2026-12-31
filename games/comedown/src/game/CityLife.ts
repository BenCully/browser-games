import * as THREE from 'three';
import { resolveCapsule, type AABB } from './Collision';
import { inInterior, ROADS, type InteriorSpot, type PlacementPoint } from './placement';

const RAT_CAP = 8;

type RatState = 'hidden' | 'dart' | 'idle' | 'scatter';

interface Rat {
  mesh: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  state: RatState;
  timer: number;
  homeX: number;
  homeZ: number;
  tx: number;
  tz: number;
  phase: number;
}

export interface LifeHost {
  scene: THREE.Scene;
  colliders: AABB[];
  doors: Array<{ x: number; z: number; r: number }>;
  interiors: InteriorSpot[];
  bounds: { min: number; max: number };
}

export class CityLife {
  readonly rats: Rat[] = [];
  readonly placedProps: PlacementPoint[] = [];
  alleyVineCount = 0;
  private windTime = { value: 0 };
  private windMeshes: THREE.Mesh[] = [];
  private squeakCd = 0;
  private dummy = new THREE.Object3D();

  constructor(private host: LifeHost) {}

  build(): void {
    this.placedProps.length = 0;
    this.alleyVineCount = 0;
    this.buildPlants();
    this.buildGrime();
    this.buildRats();
  }

  updateWind(time: number): void {
    this.windTime.value = time;
  }

  /** Reject a scatter point that sits in a road, a solid collider, a shop doorway, or an interior. */
  clearSpot(x: number, z: number, radius = 0.45): boolean {
    if (inInterior(x, z, this.host.interiors, radius)) return false;
    for (const road of ROADS) {
      if (x + radius > road.minX && x - radius < road.maxX && z + radius > road.minZ && z - radius < road.maxZ) {
        return false;
      }
    }
    for (const door of this.host.doors) {
      if (Math.hypot(x - door.x, z - door.z) < door.r + radius) return false;
    }
    for (const box of this.host.colliders) {
      const cx = Math.max(box.minX, Math.min(x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return false;
    }
    return true;
  }

  /** Fence vines hang on the chain-link, so the fence collider itself is allowed. */
  clearVineSpot(x: number, z: number, radius = 0.18): boolean {
    if (inInterior(x, z, this.host.interiors, radius)) return false;
    for (const road of ROADS) {
      if (x + radius > road.minX && x - radius < road.maxX && z + radius > road.minZ && z - radius < road.maxZ) {
        return false;
      }
    }
    for (const door of this.host.doors) {
      if (Math.hypot(x - door.x, z - door.z) < door.r + radius) return false;
    }
    for (const box of this.host.colliders) {
      const fence = box.minX > 15.1 && box.maxX < 15.7 && (box.maxY ?? 0) <= 2.3;
      if (fence) continue;
      const cx = Math.max(box.minX, Math.min(x, box.maxX));
      const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return false;
    }
    return true;
  }

  /** Reject a ground patch that overlaps a road, collider, or doorway. */
  clearRect(minX: number, maxX: number, minZ: number, maxZ: number, radius = 0.2): boolean {
    const pad = radius;
    const aMinX = minX - pad;
    const aMaxX = maxX + pad;
    const aMinZ = minZ - pad;
    const aMaxZ = maxZ + pad;
    if (
      this.host.interiors.some(
        (room) => aMinX < room.maxX && aMaxX > room.minX && aMinZ < room.maxZ && aMaxZ > room.minZ,
      )
    ) {
      return false;
    }
    for (const road of ROADS) {
      if (aMinX < road.maxX && aMaxX > road.minX && aMinZ < road.maxZ && aMaxZ > road.minZ) return false;
    }
    for (const box of this.host.colliders) {
      if (aMinX < box.maxX && aMaxX > box.minX && aMinZ < box.maxZ && aMaxZ > box.minZ) return false;
    }
    for (const door of this.host.doors) {
      const cx = Math.max(aMinX, Math.min(door.x, aMaxX));
      const cz = Math.max(aMinZ, Math.min(door.z, aMaxZ));
      if (Math.hypot(door.x - cx, door.z - cz) < door.r) return false;
    }
    return true;
  }

  rebindWind(): void {
    for (const mesh of this.windMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) this.hookWind(mat);
    }
  }

  reset(): void {
    for (const rat of this.rats) this.hideRat(rat, 1.5 + Math.random() * 3);
    this.squeakCd = 0;
  }

  update(
    dt: number,
    time: number,
    playerX: number,
    playerZ: number,
    sprinting: boolean,
    onSqueak: () => void,
  ): void {
    this.windTime.value = time;
    this.squeakCd = Math.max(0, this.squeakCd - dt);
    for (const rat of this.rats) this.stepRat(rat, dt, time, playerX, playerZ, sprinting, onSqueak);
  }

  visibleRats(): number {
    return this.rats.filter((r) => r.state !== 'hidden').length;
  }

  private mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.04, ...extras });
  }

  private hookWind(material: THREE.Material): void {
    const mat = material as THREE.MeshStandardMaterial & {
      onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
      customProgramCacheKey: () => string;
    };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windTime;
      shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
        #else
          float windPhase = 0.0;
        #endif
        float windH = max(transformed.y, 0.0);
        transformed.x += sin(uWindTime * 1.55 + windPhase) * 0.08 * windH;
        transformed.z += cos(uWindTime * 1.25 + windPhase * 1.3) * 0.045 * windH;`,
      );
    };
    mat.customProgramCacheKey = () => 'comedown-wind';
    mat.needsUpdate = true;
  }

  private instances(
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    spots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }>,
    wind: boolean,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, material, spots.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    spots.forEach((s, i) => {
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, s.ry, 0);
      this.dummy.scale.set(s.sx, s.sy, s.sz);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.host.scene.add(mesh);
    if (wind) {
      this.windMeshes.push(mesh);
      this.hookWind(material);
    }
    return mesh;
  }

  private buildPlants(): void {
    const blade = new THREE.PlaneGeometry(0.11, 0.62);
    blade.translate(0, 0.31, 0);
    const tuft = new THREE.ConeGeometry(0.22, 0.52, 5);
    tuft.translate(0, 0.19, 0);
    const weedMat = this.mat(0x3d5a28, { side: THREE.DoubleSide, roughness: 1 });
    const dryMat = this.mat(0x6a6230, { side: THREE.DoubleSide, roughness: 1 });
    const weeds: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    const dry: typeof weeds = [];

    const crack = (x: number, z: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const spot = {
          x: x + (Math.random() - 0.5) * 0.7,
          y: 0.02,
          z: z + (Math.random() - 0.5) * 0.7,
          sx: 0.7 + Math.random() * 0.6,
          sy: 0.7 + Math.random() * 0.8,
          sz: 1,
          ry: Math.random() * Math.PI,
        };
        if (!this.clearSpot(spot.x, spot.z, 0.34)) continue;
        (Math.random() < 0.35 ? dry : weeds).push(spot);
      }
    };

    for (let x = -42; x <= 42; x += 3.2) {
      if (Math.abs(x) < 6) continue;
      crack(x, 6.3, 3);
      crack(x, -6.3, 3);
      crack(x, 26.6, 2);
      crack(x, 37.4, 2);
    }
    for (let z = -36; z <= 36; z += 3.4) {
      if (Math.abs(z) < 6) continue;
      crack(6.3, z, 2);
      crack(-6.3, z, 2);
    }

    for (let i = 0; i < 110; i++) {
      crack(21.6 + Math.random() * 5.5, 8.55 + Math.random() * 1.45, 3);
    }
    for (let i = 0; i < 36; i++) {
      crack(20 + Math.random() * 16, -38 + Math.random() * 12, 2);
    }
    for (let i = 0; i < 28; i++) {
      crack(-40 + Math.random() * 14, 37.2 + Math.random() * 6, 1);
    }

    this.instances(blade, weedMat, weeds, true);
    this.instances(tuft, dryMat, dry, true);

    const planters: Array<[number, number]> = [
      [-12.4, 8.4],
      [13.6, -8.4],
      [-6.4, 8.4],
      [13.6, -6.6],
      [-12.8, -8.4],
      [22.5, 6.4],
    ];
    const planterSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    const soilSpots: typeof planterSpots = [];
    const overflow: typeof weeds = [];
    for (const [x, z] of planters) {
      if (!this.clearSpot(x, z, 0.8)) continue;
      planterSpots.push({ x, y: 0.2, z, sx: 1, sy: 1, sz: 1, ry: 0 });
      this.placedProps.push({ id: `planter-${planterSpots.length}`, kind: 'prop-planter', x, z, r: 0.7 });
      soilSpots.push({ x, y: 0.4, z, sx: 1, sy: 1, sz: 1, ry: 0 });
      for (let i = 0; i < 8; i++) {
        const ox = x + (Math.random() - 0.5) * 1.1;
        const oz = z + (Math.random() - 0.5) * 0.5;
        if (!this.clearSpot(ox, oz, 0.18)) continue;
        overflow.push({
          x: ox,
          y: 0.38,
          z: oz,
          sx: 1,
          sy: 0.9 + Math.random() * 0.7,
          sz: 1,
          ry: Math.random() * Math.PI,
        });
      }
      this.host.colliders.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.4, maxZ: z + 0.4, minY: 0, maxY: 0.45 });
    }
    if (planterSpots.length) {
      this.instances(new THREE.BoxGeometry(1.3, 0.38, 0.7), this.mat(0x4a4034), planterSpots, false);
      this.instances(new THREE.BoxGeometry(1.15, 0.08, 0.55), this.mat(0x2a2218, { roughness: 1 }), soilSpots, false);
    }
    if (overflow.length) this.instances(blade, this.mat(0x355024, { side: THREE.DoubleSide }), overflow, true);

    if (this.clearRect(21.5, 27.35, 8.5, 10.15, 0.12)) {
      const dirt = new THREE.Mesh(new THREE.PlaneGeometry(5.7, 1.55), this.mat(0x3a3224, { roughness: 1 }));
      dirt.rotation.x = -Math.PI / 2;
      dirt.position.set(24.42, 0.034, 9.32);
      this.host.scene.add(dirt);
    }
    if (this.clearSpot(23.1, 9.35, 0.7) && this.clearRect(22.4, 23.8, 8.65, 10.05, 0.12)) {
      const grassPatch = new THREE.Mesh(new THREE.CircleGeometry(0.7, 10), this.mat(0x2c3a1c, { roughness: 1 }));
      grassPatch.rotation.x = -Math.PI / 2;
      grassPatch.position.set(23.1, 0.038, 9.35);
      this.host.scene.add(grassPatch);
    }

    const trees: Array<[number, number, number]> = [
      [-12.6, -10.6, 1],
      [13.6, -10.2, 0.85],
      [-6.6, -6.6, 1.1],
      [24, 20, 0.9],
      [-34, 22, 1],
      [33, -22, 0.8],
      [22.4, 9.55, 1.05],
      [-34, -8, 0.95],
      [8.2, 26.2, 0.9],
      [-12.6, 26.4, 1],
    ];
    const trunkMat = this.mat(0x3a2a1c);
    const leafMat = this.mat(0x2a3a1c, { roughness: 1 });
    const canopy: typeof weeds = [];
    const trunks: typeof weeds = [];
    const branches: typeof weeds = [];
    for (const [x, z, s] of trees) {
      if (!this.clearSpot(x, z, 0.45)) continue;
      trunks.push({ x, y: 1.2 * s, z, sx: s, sy: s, sz: s, ry: 0 });
      this.placedProps.push({ id: `tree-${trunks.length}`, kind: 'prop-tree', x, z, r: 0.35 });
      this.host.colliders.push({
        minX: x - 0.22,
        maxX: x + 0.22,
        minZ: z - 0.22,
        maxZ: z + 0.22,
        minY: 0,
        maxY: 2.4 * s,
      });
      for (let i = 0; i < 5; i++) {
        canopy.push({
          x: x + (Math.random() - 0.5) * 0.9 * s,
          y: 2.1 * s + Math.random() * 0.7,
          z: z + (Math.random() - 0.5) * 0.9 * s,
          sx: 0.7 + Math.random() * 0.5,
          sy: 0.45 + Math.random() * 0.35,
          sz: 0.7 + Math.random() * 0.5,
          ry: Math.random() * Math.PI,
        });
      }
      branches.push({ x: x + 0.25, y: 2.05 * s, z, sx: s, sy: 1, sz: 1, ry: 0 });
    }
    if (trunks.length) this.instances(new THREE.CylinderGeometry(0.08, 0.13, 2.4, 5), trunkMat, trunks, false);
    if (branches.length) this.instances(new THREE.BoxGeometry(0.7, 0.05, 0.05), trunkMat, branches, false);
    const leafGeo = new THREE.IcosahedronGeometry(0.38, 0);
    if (canopy.length) this.instances(leafGeo, leafMat, canopy, true);

    const vineMat = this.mat(0x2f4a22, { side: THREE.DoubleSide });
    const vines: typeof weeds = [];
    for (let z = -17; z <= 17; z += 1.6) {
      if (Math.abs(z) < 5) continue;
      const x = 15.78;
      if (!this.clearVineSpot(x, z, 0.12)) continue;
      vines.push({
        x,
        y: 0.18,
        z: z + (Math.random() - 0.5) * 0.28,
        sx: 0.72,
        sy: 1.05 + Math.random() * 0.45,
        sz: 1,
        ry: Math.PI / 2 + (Math.random() - 0.5) * 0.4,
      });
      this.alleyVineCount += 1;
    }
    for (const [x, z] of [
      [-14.2, -8],
      [21.4, -8],
      [-14.2, 10],
      [23.6, 9.7],
    ] as Array<[number, number]>) {
      for (let i = 0; i < 4; i++) {
        const vx = x + i * 0.35;
        if (!this.clearSpot(vx, z, 0.2)) continue;
        vines.push({ x: vx, y: 0.2, z, sx: 1, sy: 1.6 + Math.random(), sz: 1, ry: 0 });
      }
    }
    const vineGeo = new THREE.PlaneGeometry(0.09, 1.2);
    vineGeo.translate(0, 0.55, 0);
    this.instances(vineGeo, vineMat, vines, true);
  }

  private buildGrime(): void {
    const dumpsters: Array<{ x: number; z: number; open: boolean; spill: boolean }> = [
      { x: 19.3, z: -12.2, open: true, spill: true },
      { x: 19.1, z: 13.4, open: false, spill: true },
      { x: 18.8, z: 16.2, open: true, spill: false },
      { x: -12.6, z: 11.4, open: false, spill: true },
      { x: 28.6, z: 9.45, open: true, spill: true },
      { x: -37.2, z: 25.4, open: false, spill: false },
    ];
    const bodyMat = this.mat(0x2c4a34, { metalness: 0.35, roughness: 0.55 });
    const lidMat = this.mat(0x24382a, { metalness: 0.3, roughness: 0.5 });
    const rustMat = this.mat(0x6a3a22, { metalness: 0.3, roughness: 0.7 });
    const greenBodies: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    const rustBodies: typeof greenBodies = [];
    const lids: typeof greenBodies = [];
    const openLids: boolean[] = [];
    const spillBags: typeof greenBodies = [];
    for (const d of dumpsters) {
      if (!this.clearSpot(d.x, d.z, 1.05)) continue;
      (d.spill ? rustBodies : greenBodies).push({ x: d.x, y: 0.58, z: d.z, sx: 1, sy: 1, sz: 1, ry: 0 });
      this.placedProps.push({ id: `dumpster-${this.placedProps.filter((p) => p.kind === 'prop-dumpster').length + 1}`, kind: 'prop-dumpster', x: d.x, z: d.z, r: 0.95 });
      lids.push({
        x: d.x,
        y: d.open ? 1.28 : 1.18,
        z: d.z + (d.open ? -0.42 : 0),
        sx: 1,
        sy: 1,
        sz: 1,
        ry: 0,
      });
      openLids.push(d.open);
      if (d.spill && this.clearSpot(d.x + 0.7, d.z + 0.55, 0.32)) {
        spillBags.push({ x: d.x + 0.7, y: 0.28, z: d.z + 0.55, sx: 1.1, sy: 0.8, sz: 1, ry: 0 });
      }
      this.host.colliders.push({
        minX: d.x - 0.9,
        maxX: d.x + 0.9,
        minZ: d.z - 0.62,
        maxZ: d.z + 0.62,
        minY: 0,
        maxY: 1.2,
      });
    }
    if (greenBodies.length) this.instances(new THREE.BoxGeometry(1.7, 1.15, 1.15), bodyMat, greenBodies, false);
    if (rustBodies.length) this.instances(new THREE.BoxGeometry(1.7, 1.15, 1.15), rustMat, rustBodies, false);
    if (lids.length) {
      const lidMesh = this.instances(new THREE.BoxGeometry(1.74, 0.08, 1.18), lidMat, lids, false);
      lids.forEach((lid, i) => {
        if (!openLids[i]) return;
        this.dummy.position.set(lid.x, lid.y, lid.z);
        this.dummy.rotation.set(-0.95, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        lidMesh.setMatrixAt(i, this.dummy.matrix);
      });
      lidMesh.instanceMatrix.needsUpdate = true;
    }
    if (spillBags.length) this.instances(new THREE.SphereGeometry(0.28, 6, 5), this.mat(0x1a1c18), spillBags, false);

    const bags: Array<[number, number]> = [
      [17.6, -8.4],
      [18.2, 6.4],
      [19.4, 8.8],
      [-12.2, -6.8],
      [22.8, 8.85],
      [20.4, -15],
      [-33.4, 24.6],
      [7.2, 26.4],
    ];
    const bagSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    for (const [x, z] of bags) {
      if (!this.clearSpot(x, z, 0.4)) continue;
      bagSpots.push({ x, y: 0.26, z, sx: 1, sy: 0.75, sz: 1.05, ry: 0 });
    }
    if (bagSpots.length) {
      this.instances(new THREE.SphereGeometry(0.32, 6, 5), this.mat(0x171914), bagSpots, false);
    }

    const palletSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    for (const [x, z, ry] of [
      [19.6, -8.6, 0.2],
      [17.2, 10.5, 1.1],
      [23.4, 8.55, 0.4],
      [-33.6, 25.2, 0.7],
    ] as Array<[number, number, number]>) {
      if (!this.clearSpot(x, z, 0.7)) continue;
      palletSpots.push({ x, y: 0.06, z, sx: 1, sy: 1, sz: 1, ry });
    }
    if (palletSpots.length) {
      this.instances(new THREE.BoxGeometry(1.15, 0.1, 0.9), this.mat(0x6a5234, { roughness: 0.95 }), palletSpots, false);
    }

    const cardSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    for (const [x, z] of [
      [18.4, 7.4],
      [19.8, 8.1],
      [19.2, 6.6],
      [24.0, 9.55],
      [-12.4, 8.2],
    ] as Array<[number, number]>) {
      if (!this.clearSpot(x, z, 0.4)) continue;
      cardSpots.push({ x, y: 0.04, z, sx: 1, sy: 1, sz: 1, ry: Math.random() });
    }
    if (cardSpots.length) {
      this.instances(new THREE.BoxGeometry(0.7, 0.03, 0.5), this.mat(0x8a7048, { roughness: 1 }), cardSpots, false);
    }

    const puddleGeo = new THREE.CircleGeometry(1, 10);
    puddleGeo.rotateX(-Math.PI / 2);
    const puddleSpots: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
    for (const [x, z, r] of [
      [18.2, -9.4, 0.7],
      [17.6, 7.8, 0.55],
      [18.6, 14.8, 0.48],
      [24.6, 9.15, 0.55],
      [-12.8, 8.6, 0.5],
      [20.1, 15.5, 0.42],
    ] as Array<[number, number, number]>) {
      if (!this.clearSpot(x, z, r)) continue;
      puddleSpots.push({ x, y: 0.045, z, sx: r, sy: 1, sz: r, ry: 0 });
    }
    if (puddleSpots.length) {
      this.instances(puddleGeo, this.mat(0x0c1218, { roughness: 0.08, metalness: 0.62 }), puddleSpots, false);
    }

    const litterGeo = new THREE.PlaneGeometry(0.16, 0.1);
    const litterSpots = [];
    for (let i = 0; i < 48; i++) {
      const x = 16.2 + Math.random() * 4.2;
      const z = Math.random() < 0.5 ? -16 + Math.random() * 10.2 : 6.2 + Math.random() * 10.2;
      if (!this.clearSpot(x, z, 0.12)) continue;
      litterSpots.push({
        x,
        y: 0.05,
        z,
        sx: 1,
        sy: 1,
        sz: 1,
        ry: Math.random() * Math.PI,
      });
    }
    const litter = this.instances(litterGeo, this.mat(0xcfc6b4, { side: THREE.DoubleSide }), litterSpots, false);
    litter.rotation.x = 0;
    for (let i = 0; i < litterSpots.length; i++) {
      this.dummy.position.set(litterSpots[i]!.x, 0.05, litterSpots[i]!.z);
      this.dummy.rotation.set(-Math.PI / 2, 0, litterSpots[i]!.ry);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      litter.setMatrixAt(i, this.dummy.matrix);
    }
    litter.count = litterSpots.length;
    litter.instanceMatrix.needsUpdate = true;

    this.scatterParaphernalia();
  }

  private scatterParaphernalia(): void {
    const spots: Array<[number, number]> = [
      [18.8, -11.2],
      [19.4, -7.4],
      [17.8, 8.6],
      [18.6, 12.8],
      [18.8, 14.4],
      [23.8, 9.05],
      [24.4, 9.55],
      [-12.2, 8.4],
      [20.2, -14.2],
      [18.4, 9.2],
      [22.6, 9.45],
      [-33.8, 25.6],
      [19.1, 7.2],
      [17.8, 11.4],
    ];
    const glass = this.mat(0x8ec4c8, { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.72 });
    const foil = this.mat(0x8a8e86, { metalness: 0.7, roughness: 0.35 });
    const spoon = this.mat(0xb0b4b8, { metalness: 0.75, roughness: 0.3 });
    const plastic = this.mat(0xd8e4ea, { transparent: true, opacity: 0.45, roughness: 0.4, side: THREE.DoubleSide });
    const lighter = this.mat(0xc45a2a, { roughness: 0.5 });
    const bulb = this.mat(0xd8d2c4, { roughness: 0.25, metalness: 0.1 });

    const kinds: Array<Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }>> = [
      [],
      [],
      [],
      [],
      [],
      [],
    ];
    spots.forEach(([x, z], i) => {
      if (!this.clearSpot(x, z, 0.25)) return;
      const kind = i % 6;
      const y = kind === 0 ? 0.06 : kind === 1 ? 0.05 : kind === 5 ? 0.05 : 0.035;
      kinds[kind]!.push({
        x,
        y: kind === 3 ? 0.04 : y,
        z,
        sx: 1,
        sy: kind === 1 ? 0.45 : 1,
        sz: 1,
        ry: kind === 2 ? i : 0,
      });
    });
    const pipe = new THREE.CylinderGeometry(0.035, 0.045, 0.34, 6);
    pipe.rotateZ(1.2);
    const spoonGeo = new THREE.BoxGeometry(0.26, 0.018, 0.06);
    spoonGeo.rotateZ(0.4);
    const baggie = new THREE.PlaneGeometry(0.16, 0.12);
    baggie.rotateX(-Math.PI / 2);
    const lighterGeo = new THREE.BoxGeometry(0.06, 0.11, 0.04);
    lighterGeo.rotateZ(0.8);
    const geos = [
      pipe,
      new THREE.SphereGeometry(0.09, 6, 5),
      new THREE.BoxGeometry(0.2, 0.015, 0.14),
      spoonGeo,
      baggie,
      lighterGeo,
    ];
    const mats = [glass, bulb, foil, spoon, plastic, lighter];
    kinds.forEach((group, i) => {
      if (group.length) this.instances(geos[i]!, mats[i]!, group, false);
    });
  }

  private buildRats(): void {
    const homes: Array<[number, number]> = [
      [19.2, -11.4],
      [18.6, 12.6],
      [18.6, 15.4],
      [-12.4, 7.6],
      [27.2, 10.55],
      [18.2, -9.6],
      [23.2, 9.25],
      [-33.6, 25.4],
    ];
    for (let i = 0; i < RAT_CAP; i++) {
      let [hx, hz] = homes[i]!;
      if (!this.clearSpot(hx, hz, 0.35)) {
        const nudged = [
          [hx + 0.8, hz],
          [hx - 0.8, hz],
          [hx, hz + 0.8],
          [hx, hz - 0.8],
          [hx + 1.4, hz],
          [hx - 1.4, hz],
          [hx, hz + 1.4],
          [hx, hz - 1.4],
        ].find(([x, z]) => this.clearSpot(x, z, 0.35));
        if (!nudged) continue;
        hx = nudged[0]!;
        hz = nudged[1]!;
      }
      const mesh = this.makeRat();
      mesh.visible = false;
      this.host.scene.add(mesh);
      this.rats.push({
        mesh,
        x: hx,
        z: hz,
        yaw: 0,
        state: 'hidden',
        timer: 0.15 + i * 0.2,
        homeX: hx,
        homeZ: hz,
        tx: hx,
        tz: hz,
        phase: Math.random() * 10,
      });
    }
  }

  private makeRat(): THREE.Group {
    const g = new THREE.Group();
    const fur = this.mat(0x8a7460, { roughness: 0.9 });
    const dark = this.mat(0x2a2420);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), fur);
    body.scale.set(1.55, 0.72, 0.9);
    body.position.y = 0.11;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), fur);
    head.position.set(0, 0.13, 0.17);
    g.add(head);
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), dark);
    earL.position.set(-0.05, 0.19, 0.16);
    g.add(earL);
    const earR = earL.clone();
    earR.position.x = 0.05;
    g.add(earR);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.28, 4), dark);
    tail.rotation.x = Math.PI / 2.4;
    tail.position.set(0, 0.1, -0.22);
    g.add(tail);
    g.userData.tail = tail;
    return g;
  }

  private hideRat(rat: Rat, wait: number): void {
    rat.state = 'hidden';
    rat.timer = wait;
    rat.mesh.visible = false;
    rat.x = rat.homeX;
    rat.z = rat.homeZ;
  }

  private stepRat(
    rat: Rat,
    dt: number,
    time: number,
    px: number,
    pz: number,
    sprinting: boolean,
    onSqueak: () => void,
  ): void {
    rat.timer -= dt;
    const dist = Math.hypot(px - rat.x, pz - rat.z);
    const scare = sprinting ? 7.2 : 3.6;

    if (rat.state === 'hidden') {
      if (rat.timer <= 0 && dist > 3.2) {
        rat.state = 'dart';
        rat.mesh.visible = true;
        rat.tx = rat.homeX + (Math.random() - 0.5) * 3.4;
        rat.tz = rat.homeZ + (Math.random() - 0.5) * 3.4;
        rat.timer = 1.4 + Math.random();
      }
      return;
    }

    if ((rat.state === 'dart' || rat.state === 'idle') && dist < scare) {
      rat.state = 'scatter';
      const awayX = rat.x - px;
      const awayZ = rat.z - pz;
      const len = Math.hypot(awayX, awayZ) || 1;
      rat.tx = rat.x + (awayX / len) * 4.5;
      rat.tz = rat.z + (awayZ / len) * 4.5;
      rat.timer = 1.1;
      if (this.squeakCd <= 0) {
        this.squeakCd = 0.35;
        onSqueak();
      }
    }

    if (rat.state === 'dart' && rat.timer <= 0) {
      rat.state = 'idle';
      rat.timer = 1.2 + Math.random() * 1.6;
    }
    if (rat.state === 'idle' && rat.timer <= 0) {
      rat.state = 'dart';
      rat.tx = rat.homeX + (Math.random() - 0.5) * 2.2;
      rat.tz = rat.homeZ + (Math.random() - 0.5) * 2.2;
      rat.timer = 1.2;
      if (Math.random() < 0.35) this.hideRat(rat, 2 + Math.random() * 4);
      return;
    }
    if (rat.state === 'scatter' && (rat.timer <= 0 || Math.hypot(rat.tx - rat.x, rat.tz - rat.z) < 0.2)) {
      this.hideRat(rat, 3 + Math.random() * 5);
      return;
    }

    const speed = rat.state === 'scatter' ? 5.4 : rat.state === 'dart' ? 3.2 : 0.4;
    const dx = rat.tx - rat.x;
    const dz = rat.tz - rat.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) {
      const nx = rat.x + (dx / len) * speed * dt;
      const nz = rat.z + (dz / len) * speed * dt;
      const resolved = resolveCapsule(nx, nz, 0, 0.16, 0.28, this.host.colliders, this.host.bounds, 0.05);
      if (Math.hypot(resolved.x - nx, resolved.z - nz) > 0.04) {
        this.hideRat(rat, 2.2 + Math.random() * 2);
        return;
      }
      rat.x = resolved.x;
      rat.z = resolved.z;
      rat.yaw = Math.atan2(dx, dz);
    }
    rat.mesh.position.set(rat.x, 0.02 + Math.abs(Math.sin(time * 14 + rat.phase)) * 0.015, rat.z);
    rat.mesh.rotation.y = rat.yaw;
    const tail = rat.mesh.userData.tail as THREE.Mesh;
    tail.rotation.z = Math.sin(time * 10 + rat.phase) * 0.4;
  }
}
