import * as THREE from 'three';
import { bakeMeshesVertexColored } from './batch';

export interface DressHost {
  scene: THREE.Scene;
  shopLights: THREE.PointLight[];
  extraLights: THREE.PointLight[];
  barberNeon: THREE.PointLight | null;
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

export class ShopDress {
  barberPole: THREE.Group | null = null;
  private unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  private unitPlane = new THREE.PlaneGeometry(1, 1);
  private basicCache = new Map<string, THREE.MeshBasicMaterial>();
  private dummy = new THREE.Object3D();

  constructor(private host: DressHost) {}

  dressGunShop(): void {
    const cx = 16.5;
    const cz = 23.5;
    this.fluoro(cx, 3.41, cz - 0.4, 2.6, 0.05, 0.14);
    this.fluoro(cx, 3.41, cz + 1.6, 2.6, 0.05, 0.14);
    dressBox(this.host, cx, 3.455, cz - 0.4, 2.7, 0.04, 0.2, this.host.mat(0x1a1c20));
    dressBox(this.host, cx, 3.455, cz + 1.6, 2.7, 0.04, 0.2, this.host.mat(0x1a1c20));

    dressBox(this.host, cx, 1.85, cz + 3.3, 5.4, 2.1, 0.06, this.host.mat(0x5a3e28, { roughness: 0.95 }));
    const pegMat = this.host.mat(0x8a8f96, { metalness: 0.55, roughness: 0.35 });
    for (let i = 0; i < 8; i++) {
      const peg = new THREE.Mesh(this.unitCyl, pegMat);
      peg.scale.set(0.05, 0.16, 0.05);
      peg.rotation.x = Math.PI / 2;
      peg.position.set(cx - 2.1 + (i % 4) * 1.4, 1.35 + Math.floor(i / 4) * 0.85, cz + 3.22);
      peg.castShadow = false;
      this.host.scene.add(peg);
    }

    const gunMat = this.host.mat(0x2a3138, { metalness: 0.55, roughness: 0.32 });
    const wood = this.host.mat(0x4a3220, { roughness: 0.8 });
    const guns = [
      { x: cx - 1.6, y: 2.02, sx: 1.12 },
      { x: cx, y: 2.02, sx: 1.22 },
      { x: cx + 1.6, y: 2.02, sx: 1.04 },
      { x: cx - 1.6, y: 2.62, sx: 1.08 },
      { x: cx + 1.5, y: 2.62, sx: 1.16 },
    ];
    for (const g of guns) {
      dressBox(this.host, g.x, g.y, cz + 3.12, g.sx, 0.12, 0.14, gunMat);
      dressBox(this.host, g.x + g.sx * 0.42, g.y + 0.01, cz + 3.12, g.sx * 0.38, 0.05, 0.05, gunMat);
      dressBox(this.host, g.x - g.sx * 0.42, g.y - 0.02, cz + 3.12, 0.22, 0.16, 0.1, wood);
      dressBox(this.host, g.x - g.sx * 0.18, g.y - 0.16, cz + 3.12, 0.12, 0.26, 0.1, wood);
    }

    dressBox(this.host, cx, 1.12, cz + 1.5, 3.15, 0.04, 0.58, this.host.mat(0x2a3338, { metalness: 0.25, roughness: 0.4 }));
    dressBox(this.host, cx, 1.3, cz + 1.5, 3.05, 0.32, 0.52, this.glass());
    dressBox(this.host, cx - 0.9, 1.22, cz + 1.5, 0.62, 0.1, 0.16, gunMat);
    dressBox(this.host, cx, 1.22, cz + 1.5, 0.7, 0.1, 0.16, gunMat);
    dressBox(this.host, cx + 0.9, 1.22, cz + 1.5, 0.56, 0.1, 0.16, gunMat);
    dressBox(this.host, cx + 1.35, 1.22, cz + 1.42, 0.28, 0.12, 0.22, this.host.mat(0xc4a05a, { metalness: 0.3 }));

    dressBox(this.host, cx - 3.15, 0.28, cz + 2.55, 0.7, 0.5, 0.55, this.host.mat(0x3a3228, { roughness: 0.9 }));
    dressBox(this.host, cx - 3.15, 0.72, cz + 2.55, 0.62, 0.38, 0.48, this.host.mat(0x4a4030, { roughness: 0.9 }));
    this.poster(cx - 3.95, 1.85, cz + 0.4, Math.PI / 2, 0.7, 0.9, '#d8c8a0', '#2a1810', '◎');

    this.windowGlow(cx - 2.5, 1.85, cz - 3.68, 1.15, 0.95, Math.PI, 0xc88858);
    this.windowGlow(cx + 2.5, 1.85, cz - 3.68, 1.15, 0.95, Math.PI, 0xc88858);
  }

  dressWalkIns(): void {
    this.dressOwlMart();
    this.dressBackRoom();
    this.dressBarber();
  }

  dressLTrack(): void {
    const glow = this.basic(0x8c5526);
    const strips: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number }> = [];
    for (let x = -40; x <= 40; x += 8) {
      strips.push({ x, y: 8.08, z: -41.15, sx: 6.6, sy: 0.04, sz: 0.12 });
      strips.push({ x, y: 8.08, z: -38.85, sx: 6.6, sy: 0.04, sz: 0.12 });
    }
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glow, strips.length);
    mesh.castShadow = false;
    strips.forEach((s, i) => {
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(s.sx, s.sy, s.sz);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.host.scene.add(mesh);
  }

  update(time: number): void {
    if (this.barberPole) this.barberPole.rotation.y = time * 1.6;
  }

  private dressOwlMart(): void {
    const cx = -42.2;
    const cz = 22.4;
    const backX = cx - 3.5;
    this.fluoro(cx, 3.41, cz - 1.4, 0.12, 0.05, 3.2);
    this.fluoro(cx, 3.41, cz + 1.4, 0.12, 0.05, 3.2);
    dressBox(this.host, cx, 3.455, cz - 1.4, 0.18, 0.04, 3.3, this.host.mat(0x1a1c20));
    dressBox(this.host, cx, 3.455, cz + 1.4, 0.18, 0.04, 3.3, this.host.mat(0x1a1c20));

    const shelf = this.host.mat(0x8a7a58, { roughness: 0.8 });
    for (const y of [0.72, 1.38, 2.04]) dressBox(this.host, backX + 0.28, y, cz, 0.42, 0.06, 4.5, shelf);
    for (let i = 0; i < 6; i++) {
      const z = cz - 1.9 + i * 0.72;
      dressBox(this.host, backX + 0.38, 0.9, z, 0.22, 0.28, 0.18, this.host.mat(0xd45a22, { roughness: 0.7 }));
      const soda = new THREE.Mesh(this.unitCyl, this.host.mat(0x2f8a4a, { metalness: 0.25, roughness: 0.35 }));
      soda.scale.set(0.16, 0.28, 0.16);
      soda.position.set(backX + 0.38, 1.56, z);
      soda.castShadow = false;
      this.host.scene.add(soda);
      dressBox(this.host, backX + 0.38, 2.2, z, 0.2, 0.22, 0.12, this.host.mat(0xd8c070, { roughness: 0.65 }));
    }

    const coolerX = cx + 0.4;
    dressBox(this.host, coolerX, 1.15, cz - 3.35, 1.7, 2.2, 0.7, this.glass());
    dressBox(this.host, coolerX, 1.15, cz - 3.55, 1.55, 2.05, 0.12, this.host.mat(0x1a3038, { roughness: 0.4 }));
    this.fluoro(coolerX, 2.05, cz - 3.28, 1.3, 0.06, 0.06);
    dressBox(this.host, coolerX, 0.67, cz - 3.32, 1.5, 0.04, 0.5, this.host.mat(0x8aa0a8, { metalness: 0.2 }));
    dressBox(this.host, coolerX, 1.17, cz - 3.32, 1.5, 0.04, 0.5, this.host.mat(0x8aa0a8, { metalness: 0.2 }));
    for (let i = 0; i < 5; i++) {
      for (const y of [0.85, 1.35]) {
        const bottle = new THREE.Mesh(this.unitCyl, this.host.mat(0x3aa0c8, { metalness: 0.2 }));
        bottle.scale.set(0.14, 0.32, 0.14);
        bottle.position.set(coolerX - 0.56 + i * 0.28, y, cz - 3.32);
        bottle.castShadow = false;
        this.host.scene.add(bottle);
      }
    }

    const counterX = cx - 1.5;
    dressBox(this.host, counterX, 1.16, cz + 0.7, 0.42, 0.12, 0.38, this.host.mat(0x2a2c30, { metalness: 0.3 }));
    dressBox(this.host, counterX, 1.28, cz + 0.7, 0.28, 0.16, 0.22, this.host.mat(0x1a1c20));
    dressBox(this.host, counterX, 1.16, cz - 0.85, 0.36, 0.1, 0.28, this.host.mat(0xc45a2a));
    dressBox(this.host, cx + 2.55, 0.07, cz, 1.3, 0.03, 1.6, this.host.mat(0x3a2a22, { roughness: 1 }));
    dressBox(this.host, backX + 0.08, 0.18, cz, 0.08, 0.28, 7.6, this.host.mat(0x2a241c, { roughness: 0.95 }));
    dressBox(this.host, cx + 3.74, 2.12, cz - 2.45, 0.04, 0.4, 0.66, this.host.mat(0x102018, { roughness: 0.8 }));
    this.poster(cx + 3.77, 2.12, cz - 2.45, Math.PI / 2, 0.62, 0.36, '#7dffb3', '#102018', 'OPEN');

    this.windowGlow(cx + 3.68, 1.85, cz - 2.45, 1.05, 0.95, Math.PI / 2, 0xc8a060);
    this.windowGlow(cx + 3.68, 1.85, cz + 2.45, 1.05, 0.95, Math.PI / 2, 0xc8a060);
  }

  private dressBackRoom(): void {
    const cx = 42.1;
    const cz = -28.2;
    dressBox(this.host, cx, 3.31, cz, 0.08, 0.26, 0.08, this.host.mat(0x8a7358, { roughness: 0.9 }));
    dressBox(this.host, cx, 3.2, cz, 0.12, 0.06, 0.12, this.host.mat(0x3a3228, { roughness: 0.7 }));

    dressBox(this.host, cx + 0.35, 0.16, cz + 2.35, 2.05, 0.22, 1.05, this.host.mat(0x5a4030, { roughness: 0.95 }));
    dressBox(this.host, cx + 0.35, 0.3, cz + 2.35, 1.9, 0.08, 0.92, this.host.mat(0x7a4a3a, { roughness: 1 }));
    dressBox(this.host, cx + 1.05, 0.36, cz + 2.22, 0.46, 0.1, 0.34, this.host.mat(0x3a2a22, { roughness: 1 }));

    dressBox(this.host, cx - 1.7, 0.28, cz - 2.4, 0.7, 0.5, 0.55, this.host.mat(0x5a4030, { roughness: 0.9 }));
    dressBox(this.host, cx - 1.7, 0.58, cz - 2.4, 0.28, 0.12, 0.22, this.host.mat(0x3a2a18));
    dressBox(this.host, cx - 2.35, 0.22, cz + 0.4, 0.55, 0.38, 0.7, this.host.mat(0x2a221c, { roughness: 1 }));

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
    this.fluoro(cx, 3.41, cz, 0.12, 0.05, 2.8);
    dressBox(this.host, cx, 3.455, cz, 0.18, 0.04, 2.9, this.host.mat(0x1a1c20));

    this.barberChairs(cx - 0.2, [cz - 1.55, cz + 1.35]);

    const frame = this.host.mat(0x2a3034);
    const mirror = this.basic(0xc5e4f2);
    for (const z of [cz - 1.55, cz + 1.35]) {
      dressBox(this.host, cx + 3.21, 1.85, z, 0.04, 1.45, 1.05, frame);
      dressBox(this.host, cx + 3.18, 1.85, z, 0.03, 1.28, 0.88, mirror);
    }
    dressBox(this.host, cx + 3.12, 1.12, cz, 0.16, 0.06, 3.4, this.host.mat(0x8a9098, { metalness: 0.35 }));
    const jar = new THREE.Mesh(this.unitCyl, this.host.mat(0xc5e4f2, { roughness: 0.25 }));
    jar.scale.set(0.1, 0.16, 0.1);
    jar.position.set(cx + 3.12, 1.23, cz);
    jar.castShadow = false;
    this.host.scene.add(jar);
    this.poster(cx, 1.9, cz + 3.82, Math.PI, 0.7, 0.9, '#e8f7ff', '#1a2830', 'CUT');

    const counterX = cx + 1.5;
    dressBox(this.host, counterX, 1.14, cz - 0.7, 0.38, 0.08, 0.7, this.host.mat(0x8a9098, { metalness: 0.45 }));
    dressBox(this.host, counterX, 1.15, cz + 0.55, 0.22, 0.1, 0.18, this.host.mat(0xd8d0c4));

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 6.3), this.checkeredFloor());
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.065, cz);
    floor.receiveShadow = true;
    this.host.scene.add(floor);

    this.spawnBarberPole(cx - 4.05, cz + 1.85);
    this.windowGlow(cx - 3.68, 1.85, cz - 2.45, 1.05, 0.95, -Math.PI / 2, 0x6aa8c8);
    this.windowGlow(cx - 3.68, 1.85, cz + 2.45, 1.05, 0.95, -Math.PI / 2, 0x6aa8c8);
  }

  private barberChairs(x: number, zs: number[]): void {
    const metal = this.host.mat(0x3a3030, { metalness: 0.25 });
    const vinyl = this.host.mat(0x6a2030, { roughness: 0.7 });
    const chrome = this.host.mat(0x8a8f96, { metalness: 0.5 });
    for (const z of zs) {
      dressBox(this.host, x, 0.28, z, 0.55, 0.5, 0.55, metal);
      dressBox(this.host, x, 0.58, z, 0.62, 0.12, 0.62, vinyl);
      dressBox(this.host, x + 0.28, 1.05, z, 0.1, 0.85, 0.58, vinyl);
      dressBox(this.host, x, 0.72, z + 0.38, 0.5, 0.08, 0.12, chrome);
      dressBox(this.host, x, 0.72, z - 0.38, 0.5, 0.08, 0.12, chrome);
    }
  }

  private spawnBarberPole(x: number, z: number): void {
    const pole = new THREE.Group();
    const parts: THREE.Mesh[] = [];
    const core = new THREE.Mesh(this.unitCyl, this.host.mat(0xf2f0ea, { roughness: 0.35 }));
    core.scale.set(0.28, 1.7, 0.28);
    core.position.y = 1.02;
    parts.push(core);
    const stripeMatR = this.host.mat(0xc42828, { roughness: 0.4 });
    const stripeMatB = this.host.mat(0x2450a8, { roughness: 0.4 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.3), i % 2 ? stripeMatR : stripeMatB);
      stripe.position.set(Math.cos(a) * 0.14, 0.55 + i * 0.22, Math.sin(a) * 0.14);
      stripe.rotation.y = a;
      parts.push(stripe);
    }
    const cap = new THREE.Mesh(this.unitCyl, this.host.mat(0xd8d0c0, { metalness: 0.4 }));
    cap.scale.set(0.34, 0.1, 0.34);
    cap.position.y = 1.92;
    parts.push(cap);
    const base = new THREE.Mesh(this.unitCyl, this.host.mat(0x2a2c30, { metalness: 0.4 }));
    base.scale.set(0.36, 0.16, 0.36);
    base.position.y = 0.09;
    parts.push(base);
    for (const part of parts) {
      part.updateMatrix();
      pole.add(part);
    }
    pole.updateMatrixWorld(true);
    const baked = bakeMeshesVertexColored(parts, (mesh) => mesh.matrix);
    if (baked) {
      for (const part of parts) pole.remove(part);
      pole.add(baked);
    }
    pole.position.set(x, 0, z);
    pole.userData.dynamic = true;
    this.host.scene.add(pole);
    this.barberPole = pole;
    const neon = new THREE.PointLight(0xff4a6a, 2.2, 6, 2);
    neon.position.set(x, 1.6, z);
    this.host.scene.add(neon);
    this.host.barberNeon = neon;
  }

  private fluoro(x: number, y: number, z: number, w: number, h: number, d: number): void {
    dressBox(this.host, x, y, z, w, h, d, this.basic(0xd8f0d0));
  }

  private windowGlow(x: number, y: number, z: number, w: number, h: number, rotY: number, color: number): void {
    const pane = new THREE.Mesh(this.unitPlane, this.basic(color, true));
    pane.scale.set(w, h, 1);
    pane.position.set(x, y, z);
    pane.rotation.y = rotY;
    pane.castShadow = false;
    this.host.scene.add(pane);
    const frame = this.host.mat(0x1a1410, { roughness: 0.9 });
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    const tx = Math.cos(rotY);
    const tz = -Math.sin(rotY);
    const thick = 0.07;
    dressBox(this.host, x + tx * (w / 2 + thick / 2), y, z + tz * (w / 2 + thick / 2), Math.abs(tx) * thick + Math.abs(nx) * 0.08, h + thick * 2, Math.abs(tz) * thick + Math.abs(nz) * 0.08, frame);
    dressBox(this.host, x - tx * (w / 2 + thick / 2), y, z - tz * (w / 2 + thick / 2), Math.abs(tx) * thick + Math.abs(nx) * 0.08, h + thick * 2, Math.abs(tz) * thick + Math.abs(nz) * 0.08, frame);
    dressBox(this.host, x, y + h / 2 + thick / 2, z, Math.abs(tx) * (w + thick * 2) + Math.abs(nx) * 0.08, thick, Math.abs(tz) * (w + thick * 2) + Math.abs(nz) * 0.08, frame);
    dressBox(this.host, x, y - h / 2 - thick / 2, z, Math.abs(tx) * (w + thick * 2) + Math.abs(nx) * 0.08, thick, Math.abs(tz) * (w + thick * 2) + Math.abs(nz) * 0.08, frame);
    dressBox(this.host, x, y, z, Math.abs(tx) * 0.05 + Math.abs(nx) * 0.08, h, Math.abs(tz) * 0.05 + Math.abs(nz) * 0.08, frame);
  }

  private poster(x: number, y: number, z: number, rotY: number, w: number, h: number, fg: string, bg: string, label: string): void {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 116, 148);
    ctx.fillStyle = fg;
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 84);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(this.unitPlane, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.host.scene.add(mesh);
  }

  private checkeredFloor(): THREE.MeshStandardMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#d8d0c4' : '#2a3034';
        ctx.fillRect(x * 8, y * 8, 8, 8);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 7);
    tex.magFilter = THREE.NearestFilter;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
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
      ? new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.46,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      : new THREE.MeshBasicMaterial({ color });
    this.basicCache.set(key, created);
    return created;
  }
}
