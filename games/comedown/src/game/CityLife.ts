import * as THREE from 'three';
import type { AABB } from './Collision';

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
}

export class CityLife {
  readonly rats: Rat[] = [];
  private windTime = { value: 0 };
  private windMeshes: THREE.Mesh[] = [];
  private squeakCd = 0;
  private dummy = new THREE.Object3D();

  constructor(private host: LifeHost) {}

  build(): void {
    this.buildPlants();
    this.buildGrime();
    this.buildRats();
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
        (Math.random() < 0.35 ? dry : weeds).push(spot);
      }
    };

    for (let x = -42; x <= 42; x += 3.2) {
      if (Math.abs(x) < 6) continue;
      crack(x, 5.6, 3);
      crack(x, -5.6, 3);
      crack(x, 27.4, 2);
      crack(x, 36.6, 2);
    }
    for (let z = -36; z <= 36; z += 3.4) {
      if (Math.abs(z) < 6) continue;
      crack(5.6, z, 2);
      crack(-5.6, z, 2);
    }

    for (let i = 0; i < 110; i++) {
      crack(26 + Math.random() * 12, 2 + Math.random() * 12, 3);
    }
    for (let i = 0; i < 36; i++) {
      crack(20 + Math.random() * 16, -38 + Math.random() * 12, 2);
    }
    for (let i = 0; i < 28; i++) {
      crack(-40 + Math.random() * 14, 26 + Math.random() * 12, 1);
    }

    this.instances(blade, weedMat, weeds, true);
    this.instances(tuft, dryMat, dry, true);

    const planterMat = this.mat(0x4a4034);
    const soilMat = this.mat(0x2a2218, { roughness: 1 });
    const planters: Array<[number, number]> = [
      [-12.5, 6.4],
      [12.2, -6.5],
      [-6.6, 14.5],
      [7.2, 18.5],
      [-20, -6.2],
      [22.5, 6.4],
    ];
    for (const [x, z] of planters) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.38, 0.7), planterMat);
      box.position.set(x, 0.2, z);
      box.castShadow = true;
      this.host.scene.add(box);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.55), soilMat);
      soil.position.set(x, 0.4, z);
      this.host.scene.add(soil);
      this.host.colliders.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.4, maxZ: z + 0.4, minY: 0, maxY: 0.45 });
      const overflow: typeof weeds = [];
      for (let i = 0; i < 8; i++) {
        overflow.push({
          x: x + (Math.random() - 0.5) * 1.1,
          y: 0.38,
          z: z + (Math.random() - 0.5) * 0.5,
          sx: 1,
          sy: 0.9 + Math.random() * 0.7,
          sz: 1,
          ry: Math.random() * Math.PI,
        });
      }
      this.instances(blade, this.mat(0x355024, { side: THREE.DoubleSide }), overflow, true);
    }

    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), this.mat(0x3a3224, { roughness: 1 }));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.set(32, 0.034, 8);
    this.host.scene.add(dirt);
    const grassPatch = new THREE.Mesh(new THREE.CircleGeometry(3.4, 10), this.mat(0x2c3a1c, { roughness: 1 }));
    grassPatch.rotation.x = -Math.PI / 2;
    grassPatch.position.set(30.2, 0.038, 10.4);
    this.host.scene.add(grassPatch);

    const trees: Array<[number, number, number]> = [
      [-10.5, 6.8, 1],
      [11.2, -6.7, 0.85],
      [-6.8, -14, 1.1],
      [24, 20, 0.9],
      [-28, 18, 1],
      [30, -18, 0.8],
      [34, 12, 1.05],
      [-34, -8, 0.95],
      [8, 30, 0.9],
      [-14, 34, 1],
    ];
    const trunkMat = this.mat(0x3a2a1c);
    const leafMat = this.mat(0x2a3a1c, { roughness: 1 });
    const canopy: typeof weeds = [];
    for (const [x, z, s] of trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 2.4 * s, 5), trunkMat);
      trunk.position.set(x, 1.2 * s, z);
      trunk.rotation.z = (Math.random() - 0.5) * 0.18;
      trunk.castShadow = true;
      this.host.scene.add(trunk);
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
      const branch = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 0.05, 0.05), trunkMat);
      branch.position.set(x + 0.25, 2.05 * s, z);
      branch.rotation.z = 0.4;
      this.host.scene.add(branch);
    }
    const leafGeo = new THREE.IcosahedronGeometry(0.38, 0);
    this.instances(leafGeo, leafMat, canopy, true);

    const vineMat = this.mat(0x2f4a22, { side: THREE.DoubleSide });
    const vines: typeof weeds = [];
    for (let z = -17; z <= 17; z += 1.6) {
      if (Math.abs(z) < 5) continue;
      vines.push({ x: 15.55, y: 0.3, z, sx: 1, sy: 1.4 + Math.random(), sz: 1, ry: Math.PI / 2 });
    }
    for (const [x, z] of [
      [-14.2, -8],
      [21.4, -8],
      [-14.2, 10],
      [31.2, 8],
    ] as Array<[number, number]>) {
      for (let i = 0; i < 4; i++) {
        vines.push({ x: x + i * 0.35, y: 0.2, z, sx: 1, sy: 1.6 + Math.random(), sz: 1, ry: 0 });
      }
    }
    const vineGeo = new THREE.PlaneGeometry(0.18, 1.1);
    vineGeo.translate(0, 0.55, 0);
    this.instances(vineGeo, vineMat, vines, true);
  }

  private buildGrime(): void {
    const dumpsters: Array<{ x: number; z: number; open: boolean; spill: boolean }> = [
      { x: 19.3, z: -12.2, open: true, spill: true },
      { x: 19.1, z: 13.4, open: false, spill: true },
      { x: 12.6, z: 14.6, open: true, spill: false },
      { x: -8.4, z: 16.8, open: false, spill: true },
      { x: 33.4, z: 4.2, open: true, spill: true },
      { x: -30.5, z: 30.2, open: false, spill: false },
    ];
    const bodyMat = this.mat(0x2c4a34, { metalness: 0.35, roughness: 0.55 });
    const lidMat = this.mat(0x24382a, { metalness: 0.3, roughness: 0.5 });
    const rustMat = this.mat(0x6a3a22, { metalness: 0.3, roughness: 0.7 });
    for (const d of dumpsters) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 1.15), d.spill ? rustMat : bodyMat);
      body.position.set(d.x, 0.58, d.z);
      body.castShadow = true;
      body.receiveShadow = true;
      this.host.scene.add(body);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 1.18), lidMat);
      lid.position.set(d.x, d.open ? 1.28 : 1.18, d.z + (d.open ? -0.42 : 0));
      lid.rotation.x = d.open ? -0.95 : 0;
      this.host.scene.add(lid);
      this.host.colliders.push({
        minX: d.x - 0.9,
        maxX: d.x + 0.9,
        minZ: d.z - 0.62,
        maxZ: d.z + 0.62,
        minY: 0,
        maxY: 1.2,
      });
      if (d.spill) {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), this.mat(0x1a1c18));
        bag.scale.set(1.1, 0.8, 1);
        bag.position.set(d.x + 0.7, 0.28, d.z + 0.55);
        this.host.scene.add(bag);
      }
    }

    const bags: Array<[number, number]> = [
      [17.4, -4.2],
      [18.2, 6.4],
      [11.2, 5.4],
      [-7.5, 6.8],
      [31.2, 9.4],
      [20.4, -15],
      [-18, 6.2],
      [6.4, 28.5],
    ];
    const bagMat = this.mat(0x171914);
    for (const [x, z] of bags) {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 5), bagMat);
      bag.scale.set(1, 0.75, 1.05);
      bag.position.set(x, 0.26, z);
      this.host.scene.add(bag);
    }

    const palletMat = this.mat(0x6a5234, { roughness: 0.95 });
    for (const [x, z, ry] of [
      [19.6, -2.2, 0.2],
      [17.2, 10.5, 1.1],
      [30.4, 6.2, 0.4],
      [-29, 28, 0.7],
    ] as Array<[number, number, number]>) {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.9), palletMat);
      pallet.position.set(x, 0.06, z);
      pallet.rotation.y = ry;
      this.host.scene.add(pallet);
    }

    const cardMat = this.mat(0x8a7048, { roughness: 1 });
    for (const [x, z] of [
      [18.4, 3.2],
      [19.8, 8.1],
      [12.8, 6.1],
      [31.8, 11],
      [-9, 5.8],
    ] as Array<[number, number]>) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.03, 0.5), cardMat);
      card.position.set(x, 0.04, z);
      card.rotation.y = Math.random();
      this.host.scene.add(card);
    }

    const puddleMat = this.mat(0x0c1218, { roughness: 0.08, metalness: 0.62 });
    for (const [x, z, r] of [
      [18.2, -9.4, 0.7],
      [17.6, 7.8, 0.55],
      [12.2, 12.4, 0.48],
      [32.6, 7.2, 0.8],
      [-8.8, 14.2, 0.5],
      [20.1, 15.5, 0.42],
    ] as Array<[number, number, number]>) {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(r, 10), puddleMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(x, 0.045, z);
      this.host.scene.add(puddle);
    }

    const litterGeo = new THREE.PlaneGeometry(0.16, 0.1);
    const litterSpots = [];
    for (let i = 0; i < 48; i++) {
      litterSpots.push({
        x: 16.2 + Math.random() * 4.2,
        y: 0.05,
        z: -16 + Math.random() * 32,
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
    litter.instanceMatrix.needsUpdate = true;

    this.scatterParaphernalia();
  }

  private scatterParaphernalia(): void {
    const spots: Array<[number, number]> = [
      [18.8, -11.2],
      [19.4, -7.4],
      [17.8, 8.6],
      [18.6, 12.8],
      [12.4, 13.8],
      [32.2, 5.1],
      [33.1, 9.6],
      [-8.2, 15.6],
      [20.2, -14.2],
      [17.1, 1.8],
      [31.4, 10.8],
      [-29.6, 29.4],
      [11.6, 6.6],
      [19.7, 4.4],
    ];
    const glass = this.mat(0x8ec4c8, { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.72 });
    const foil = this.mat(0x8a8e86, { metalness: 0.7, roughness: 0.35 });
    const spoon = this.mat(0xb0b4b8, { metalness: 0.75, roughness: 0.3 });
    const plastic = this.mat(0xd8e4ea, { transparent: true, opacity: 0.45, roughness: 0.4 });
    const lighter = this.mat(0xc45a2a, { roughness: 0.5 });
    const bulb = this.mat(0xd8d2c4, { roughness: 0.25, metalness: 0.1 });

    spots.forEach(([x, z], i) => {
      const kind = i % 6;
      let mesh: THREE.Mesh;
      if (kind === 0) {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 6), glass);
        mesh.rotation.z = 1.2;
        mesh.position.set(x, 0.06, z);
      } else if (kind === 1) {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), bulb);
        mesh.scale.set(1, 0.45, 1);
        mesh.position.set(x, 0.05, z);
      } else if (kind === 2) {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.14), foil);
        mesh.rotation.y = i;
        mesh.position.set(x, 0.035, z);
      } else if (kind === 3) {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.06), spoon);
        mesh.rotation.z = 0.4;
        mesh.position.set(x, 0.04, z);
      } else if (kind === 4) {
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), plastic);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(x, 0.035, z);
      } else {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.04), lighter);
        mesh.rotation.z = 0.8;
        mesh.position.set(x, 0.05, z);
      }
      mesh.castShadow = false;
      this.host.scene.add(mesh);
    });
  }

  private buildRats(): void {
    const homes: Array<[number, number]> = [
      [19.2, -11.4],
      [18.6, 12.6],
      [12.8, 14.2],
      [-8.1, 16.2],
      [33.2, 4.6],
      [17.6, -3.4],
      [31.6, 9.2],
      [-30.2, 29.6],
    ];
    for (let i = 0; i < RAT_CAP; i++) {
      const [hx, hz] = homes[i]!;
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
      rat.x += (dx / len) * speed * dt;
      rat.z += (dz / len) * speed * dt;
      rat.yaw = Math.atan2(dx, dz);
    }
    rat.mesh.position.set(rat.x, 0.02 + Math.abs(Math.sin(time * 14 + rat.phase)) * 0.015, rat.z);
    rat.mesh.rotation.y = rat.yaw;
    const tail = rat.mesh.userData.tail as THREE.Mesh;
    tail.rotation.z = Math.sin(time * 10 + rat.phase) * 0.4;
  }
}
