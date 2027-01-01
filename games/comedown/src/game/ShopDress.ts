import * as THREE from 'three';

export interface DressHost {
  scene: THREE.Scene;
  shopLights: THREE.PointLight[];
  extraLights: THREE.PointLight[];
  mat: (color: number, extras?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  addBox: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    collide?: boolean,
  ) => THREE.Mesh;
}

function dressBox(
  host: DressHost,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = host.addBox(x, y, z, w, h, d, material, false);
  mesh.castShadow = false;
  return mesh;
}

interface Spot {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
}

export class ShopDress {
  barberPole: THREE.Group | null = null;
  private dummy = new THREE.Object3D();
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  private unitPlane = new THREE.PlaneGeometry(1, 1);
  private basicCache = new Map<string, THREE.MeshBasicMaterial>();
  private fluoroSpots: Spot[] = [];
  private glowSpots = new Map<number, Spot[]>();

  constructor(private host: DressHost) {}

  dressGunShop(): void {
    const cx = 16.5;
    const cz = 23.5;
    this.fluoro(cx, 3.22, cz - 0.4, 2.6, 0.06, 0.14);
    this.fluoro(cx, 3.22, cz + 1.6, 2.6, 0.06, 0.14);

    dressBox(this.host, cx, 1.85, cz + 3.28, 5.4, 2.1, 0.06, this.host.mat(0x5a3e28, { roughness: 0.95 }));
    const pegs: Spot[] = [];
    for (let i = 0; i < 8; i++) {
      pegs.push({ x: cx - 2.1 + (i % 4) * 1.4, y: 1.35 + Math.floor(i / 4) * 0.85, z: cz + 3.22, sx: 0.08, sy: 0.08, sz: 0.16, ry: 0 });
    }
    this.instances(this.unitCyl, this.host.mat(0x8a8f96, { metalness: 0.55, roughness: 0.35 }), pegs);

    const guns: Spot[] = [
      { x: cx - 1.6, y: 2.02, z: cz + 3.12, sx: 1.12, sy: 0.12, sz: 0.14, ry: 0 },
      { x: cx, y: 2.02, z: cz + 3.12, sx: 1.22, sy: 0.13, sz: 0.14, ry: 0 },
      { x: cx + 1.6, y: 2.02, z: cz + 3.12, sx: 1.04, sy: 0.12, sz: 0.14, ry: 0 },
      { x: cx - 1.6, y: 2.62, z: cz + 3.12, sx: 1.08, sy: 0.12, sz: 0.14, ry: 0 },
      { x: cx + 1.5, y: 2.62, z: cz + 3.12, sx: 1.16, sy: 0.12, sz: 0.14, ry: 0 },
    ];
    const barrels: Spot[] = guns.map((g) => ({
      ...g,
      x: g.x + g.sx * 0.42,
      y: g.y + 0.01,
      sx: g.sx * 0.38,
      sy: 0.05,
      sz: 0.05,
    }));
    const stocks: Spot[] = guns.map((g) => ({
      ...g,
      x: g.x - g.sx * 0.42,
      y: g.y - 0.02,
      sx: 0.22,
      sy: 0.16,
      sz: 0.1,
    }));
    const grips: Spot[] = guns.map((g) => ({ ...g, x: g.x - g.sx * 0.18, y: g.y - 0.16, sx: 0.12, sy: 0.26, sz: 0.1 }));
    this.instances(this.unitBox, this.host.mat(0x2a3138, { metalness: 0.55, roughness: 0.32 }), [...guns, ...barrels]);
    this.instances(this.unitBox, this.host.mat(0x4a3220, { roughness: 0.8 }), [...stocks, ...grips]);

    dressBox(this.host, cx, 0.78, cz + 1.5, 3.2, 0.7, 0.62, this.host.mat(0x2a3338, { metalness: 0.25, roughness: 0.4 }));
    dressBox(this.host, cx, 1.28, cz + 1.5, 3.15, 0.32, 0.58, this.glass());
    const caseGuns: Spot[] = [
      { x: cx - 0.9, y: 1.22, z: cz + 1.5, sx: 0.62, sy: 0.1, sz: 0.16, ry: 0.2 },
      { x: cx, y: 1.22, z: cz + 1.5, sx: 0.7, sy: 0.1, sz: 0.16, ry: -0.1 },
      { x: cx + 0.9, y: 1.22, z: cz + 1.5, sx: 0.56, sy: 0.1, sz: 0.16, ry: 0.15 },
    ];
    this.instances(this.unitBox, this.host.mat(0x24282c, { metalness: 0.5 }), caseGuns);
    dressBox(this.host, cx + 1.35, 1.22, cz + 1.42, 0.28, 0.12, 0.22, this.host.mat(0xc4a05a, { metalness: 0.3 }));

    this.windowGlow(cx - 2.5, 1.85, cz - 3.68, 1.15, 0.95, Math.PI, 0xc88858);
    this.windowGlow(cx + 2.5, 1.85, cz - 3.68, 1.15, 0.95, Math.PI, 0xc88858);
  }

  dressWalkIns(): void {
    this.dressOwlMart();
    this.dressBackRoom();
    this.dressBarber();
    this.flushShared();
  }

  dressLTrack(): void {
    this.flushShared();
    const glow = this.basic(0x6a3e1c);
    const strips: Spot[] = [];
    for (let x = -40; x <= 40; x += 8) {
      strips.push({ x, y: 8.08, z: -41.15, sx: 6.6, sy: 0.04, sz: 0.12, ry: 0 });
      strips.push({ x, y: 8.08, z: -38.85, sx: 6.6, sy: 0.04, sz: 0.12, ry: 0 });
    }
    this.instances(this.unitBox, glow, strips);
    for (const x of [-24, 8]) {
      const light = new THREE.PointLight(0xffb060, 5.5, 18, 1.8);
      light.position.set(x, 6.8, -40);
      this.host.scene.add(light);
      this.host.extraLights.push(light);
    }
  }

  update(time: number): void {
    if (this.barberPole) this.barberPole.rotation.y = time * 1.6;
  }

  private dressOwlMart(): void {
    const cx = -42.2;
    const cz = 22.4;
    const backX = cx - 3.5;
    this.fluoro(cx, 3.22, cz - 1.4, 0.12, 0.05, 3.2);
    this.fluoro(cx, 3.22, cz + 1.4, 0.12, 0.05, 3.2);

    const shelves: Spot[] = [0.72, 1.38, 2.04].map((y) => ({
      x: backX + 0.28, y, z: cz, sx: 0.42, sy: 0.06, sz: 4.5, ry: 0,
    }));
    this.instances(this.unitBox, this.host.mat(0x8a7a58, { roughness: 0.8 }), shelves);
    const chips: Spot[] = [];
    const soda: Spot[] = [];
    const smoke: Spot[] = [];
    for (let i = 0; i < 6; i++) {
      const z = cz - 1.9 + i * 0.72;
      chips.push({ x: backX + 0.38, y: 0.9, z, sx: 0.22, sy: 0.28, sz: 0.18, ry: 0.1 });
      soda.push({ x: backX + 0.38, y: 1.56, z, sx: 0.16, sy: 0.28, sz: 0.16, ry: 0 });
      smoke.push({ x: backX + 0.38, y: 2.2, z, sx: 0.2, sy: 0.22, sz: 0.12, ry: 0 });
    }
    this.instances(this.unitBox, this.host.mat(0xd45a22, { roughness: 0.7 }), chips);
    this.instances(this.unitCyl, this.host.mat(0x2f8a4a, { metalness: 0.25, roughness: 0.35 }), soda);
    this.instances(this.unitBox, this.host.mat(0xd8c070, { roughness: 0.65 }), smoke);

    const coolerX = cx + 0.4;
    dressBox(this.host, coolerX, 1.15, cz - 3.35, 1.7, 2.2, 0.7, this.glass());
    dressBox(this.host, coolerX, 1.15, cz - 3.55, 1.55, 2.05, 0.12, this.host.mat(0x1a3038, { roughness: 0.4 }));
    this.fluoro(coolerX, 2.05, cz - 3.28, 1.3, 0.06, 0.06);
    const bottles: Spot[] = [];
    for (let i = 0; i < 5; i++) {
      bottles.push({ x: coolerX - 0.56 + i * 0.28, y: 0.85, z: cz - 3.32, sx: 0.14, sy: 0.32, sz: 0.14, ry: 0 });
      bottles.push({ x: coolerX - 0.56 + i * 0.28, y: 1.35, z: cz - 3.32, sx: 0.14, sy: 0.32, sz: 0.14, ry: 0 });
    }
    this.instances(this.unitCyl, this.host.mat(0x3aa0c8, { metalness: 0.2 }), bottles);

    const counterX = cx - 1.5;
    dressBox(this.host, counterX, 1.16, cz + 0.7, 0.42, 0.12, 0.38, this.host.mat(0x2a2c30, { metalness: 0.3 }));
    dressBox(this.host, counterX, 1.28, cz + 0.7, 0.28, 0.16, 0.22, this.host.mat(0x1a1c20));
    dressBox(this.host, counterX, 1.16, cz - 0.85, 0.36, 0.1, 0.28, this.host.mat(0xc45a2a));

    this.windowGlow(cx + 3.68, 1.85, cz - 2.45, 1.05, 0.95, Math.PI / 2, 0xc8a060);
    this.windowGlow(cx + 3.68, 1.85, cz + 2.45, 1.05, 0.95, Math.PI / 2, 0xc8a060);
  }

  private dressBackRoom(): void {
    const cx = 42.1;
    const cz = -28.2;
    dressBox(this.host, cx, 3.42, cz, 0.04, 0.28, 0.04, this.host.mat(0x2a241c));

    dressBox(this.host, cx + 0.35, 0.16, cz + 2.35, 2.05, 0.22, 1.05, this.host.mat(0x5a4030, { roughness: 0.95 }));
    dressBox(this.host, cx + 0.35, 0.3, cz + 2.35, 1.9, 0.08, 0.92, this.host.mat(0x7a4a3a, { roughness: 1 }));
    dressBox(this.host, cx + 1.05, 0.36, cz + 2.22, 0.46, 0.1, 0.34, this.host.mat(0x3a2a22, { roughness: 1 }));

    dressBox(this.host, cx - 1.7, 0.28, cz - 2.4, 0.7, 0.5, 0.55, this.host.mat(0x5a4030, { roughness: 0.9 }));
    dressBox(this.host, cx - 1.7, 0.58, cz - 2.4, 0.28, 0.12, 0.22, this.host.mat(0x3a2a18));
    dressBox(this.host, cx + 1.55, 0.22, cz + 0.4, 0.55, 0.38, 0.7, this.host.mat(0x2a221c, { roughness: 1 }));

    const stainGeo = new THREE.CircleGeometry(0.55, 10);
    const stainMat = this.host.mat(0x1a1410, { roughness: 1 });
    const stain = new THREE.Mesh(stainGeo, stainMat);
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(cx + 0.4, 0.07, cz - 0.6);
    stain.castShadow = false;
    this.host.scene.add(stain);
    const stain2 = new THREE.Mesh(stainGeo, stainMat);
    stain2.rotation.x = -Math.PI / 2;
    stain2.scale.setScalar(0.7);
    stain2.position.set(cx - 0.8, 0.071, cz + 1.1);
    stain2.castShadow = false;
    this.host.scene.add(stain2);

    dressBox(this.host, cx + 3.38, 1.9, cz + 2.4, 0.08, 1.3, 1.5, this.host.mat(0x3a2a1c, { roughness: 0.95 }));
    this.windowGlow(cx - 3.68, 1.8, cz - 2.45, 0.95, 0.85, -Math.PI / 2, 0xb85a38);
  }

  private dressBarber(): void {
    const cx = 42.1;
    const cz = 42.0;
    this.fluoro(cx, 3.22, cz, 0.12, 0.05, 2.8);

    this.barberChairs(cx - 0.2, [cz - 1.55, cz + 1.35]);

    const frames: Spot[] = [cz - 1.55, cz + 1.35].map((z) => ({
      x: cx + 3.21, y: 1.85, z, sx: 0.04, sy: 1.45, sz: 1.05, ry: 0,
    }));
    const mirrors: Spot[] = [cz - 1.55, cz + 1.35].map((z) => ({
      x: cx + 3.18, y: 1.85, z, sx: 0.03, sy: 1.28, sz: 0.88, ry: 0,
    }));
    this.instances(this.unitBox, this.host.mat(0x2a3034), frames);
    this.instances(this.unitBox, this.basic(0xc5e4f2), mirrors);

    const counterX = cx + 1.5;
    dressBox(this.host, counterX, 1.16, cz - 0.7, 0.38, 0.08, 0.7, this.host.mat(0x8a9098, { metalness: 0.45 }));
    dressBox(this.host, counterX, 1.22, cz + 0.55, 0.22, 0.1, 0.18, this.host.mat(0xd8d0c4));

    const tileA = this.host.mat(0xd8d0c4, { roughness: 0.55 });
    const tileB = this.host.mat(0x2a3034, { roughness: 0.55 });
    const tilesA: Spot[] = [];
    const tilesB: Spot[] = [];
    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 7; iz++) {
        const spot = { x: cx - 2.4 + ix * 0.85, y: 0.065, z: cz - 3.1 + iz * 0.9, sx: 0.82, sy: 0.02, sz: 0.86, ry: 0 };
        ((ix + iz) % 2 === 0 ? tilesA : tilesB).push(spot);
      }
    }
    this.instances(this.unitBox, tileA, tilesA);
    this.instances(this.unitBox, tileB, tilesB);

    this.spawnBarberPole(cx - 4.05, cz + 1.35);
    this.windowGlow(cx - 3.68, 1.85, cz - 2.45, 1.05, 0.95, -Math.PI / 2, 0x6aa8c8);
    this.windowGlow(cx - 3.68, 1.85, cz + 2.45, 1.05, 0.95, -Math.PI / 2, 0x6aa8c8);
  }

  private barberChairs(x: number, zs: number[]): void {
    const bases: Spot[] = [];
    const seats: Spot[] = [];
    const backs: Spot[] = [];
    const arms: Spot[] = [];
    for (const z of zs) {
      bases.push({ x, y: 0.28, z, sx: 0.55, sy: 0.5, sz: 0.55, ry: 0 });
      seats.push({ x, y: 0.58, z, sx: 0.62, sy: 0.12, sz: 0.62, ry: 0 });
      backs.push({ x: x + 0.28, y: 1.05, z, sx: 0.1, sy: 0.85, sz: 0.58, ry: 0 });
      arms.push({ x, y: 0.72, z: z + 0.38, sx: 0.5, sy: 0.08, sz: 0.12, ry: 0 });
      arms.push({ x, y: 0.72, z: z - 0.38, sx: 0.5, sy: 0.08, sz: 0.12, ry: 0 });
    }
    this.instances(this.unitBox, this.host.mat(0x3a3030, { metalness: 0.25 }), bases);
    this.instances(this.unitBox, this.host.mat(0x6a2030, { roughness: 0.7 }), [...seats, ...backs]);
    this.instances(this.unitBox, this.host.mat(0x8a8f96, { metalness: 0.5 }), arms);
  }

  private spawnBarberPole(x: number, z: number): void {
    const pole = new THREE.Group();
    const core = new THREE.Mesh(this.unitCyl, this.host.mat(0xf2f0ea, { roughness: 0.35 }));
    core.scale.set(0.28, 1.7, 0.28);
    core.position.y = 1.15;
    pole.add(core);
    const stripeMatR = this.host.mat(0xc42828, { roughness: 0.4 });
    const stripeMatB = this.host.mat(0x2450a8, { roughness: 0.4 });
    const red: Spot[] = [];
    const blue: Spot[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spot = { x: Math.cos(a) * 0.14, y: 0.55 + i * 0.22, z: Math.sin(a) * 0.14, sx: 0.08, sy: 0.22, sz: 0.3, ry: a };
      (i % 2 ? red : blue).push(spot);
    }
    pole.add(this.makeInstances(this.unitBox, stripeMatR, red));
    pole.add(this.makeInstances(this.unitBox, stripeMatB, blue));
    const cap = new THREE.Mesh(this.unitCyl, this.host.mat(0xd8d0c0, { metalness: 0.4 }));
    cap.scale.set(0.34, 0.1, 0.34);
    cap.position.y = 2.05;
    pole.add(cap);
    const base = new THREE.Mesh(this.unitCyl, this.host.mat(0x2a2c30, { metalness: 0.4 }));
    base.scale.set(0.36, 0.16, 0.36);
    base.position.y = 0.18;
    pole.add(base);
    pole.position.set(x, 0, z);
    pole.userData.dynamic = true;
    this.host.scene.add(pole);
    this.barberPole = pole;
    const neon = new THREE.PointLight(0xff4a6a, 2.2, 6, 2);
    neon.position.set(x, 1.6, z);
    this.host.scene.add(neon);
    this.host.extraLights.push(neon);
  }

  private fluoro(x: number, y: number, z: number, w: number, h: number, d: number): void {
    this.fluoroSpots.push({ x, y, z, sx: w, sy: h, sz: d, ry: 0 });
  }

  private windowGlow(x: number, y: number, z: number, w: number, h: number, rotY: number, color: number): void {
    const list = this.glowSpots.get(color) ?? [];
    list.push({ x, y, z, sx: w, sy: h, sz: 1, ry: rotY });
    this.glowSpots.set(color, list);
  }

  private flushShared(): void {
    this.instances(this.unitBox, this.basic(0xd8f0d0), this.fluoroSpots);
    this.fluoroSpots = [];
    for (const [color, spots] of this.glowSpots) {
      this.instances(this.unitPlane, this.basic(color, true), spots);
    }
    this.glowSpots.clear();
  }

  private glass(): THREE.MeshBasicMaterial {
    const key = 'glass';
    const hit = this.basicCache.get(key);
    if (hit) return hit;
    const created = new THREE.MeshBasicMaterial({
      color: 0x6a9aaa,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.basicCache.set(key, created);
    return created;
  }

  private basic(color: number, glow = false): THREE.MeshBasicMaterial {
    const key = `${color}:${glow ? 1 : 0}`;
    const hit = this.basicCache.get(key);
    if (hit) return hit;
    const created = glow
      ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.46, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ color });
    this.basicCache.set(key, created);
    return created;
  }

  private instances(geo: THREE.BufferGeometry, material: THREE.Material, spots: Spot[]): void {
    if (!spots.length) return;
    this.host.scene.add(this.makeInstances(geo, material, spots));
  }

  private makeInstances(geo: THREE.BufferGeometry, material: THREE.Material, spots: Spot[]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, material, spots.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    spots.forEach((s, i) => {
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, s.ry, 0);
      this.dummy.scale.set(s.sx, s.sy, s.sz);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    return mesh;
  }
}
