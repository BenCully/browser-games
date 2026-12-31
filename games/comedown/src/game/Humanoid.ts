import * as THREE from 'three';
import { bakeVertexColored, mergeMeshes, mergeRigidChildren } from './batch';

export type CharacterStyle =
  | 'player'
  | 'wanderer'
  | 'dealer_face'
  | 'buyer'
  | 'cop_patrol'
  | 'worker'
  | 'rival'
  | 'clerk'
  | 'gun_clerk'
  | 'bodega_clerk'
  | 'trap_dealer'
  | 'barber'
  | 'gang';

interface Parts {
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  foreL: THREE.Object3D;
  foreR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  shinL: THREE.Object3D;
  shinR: THREE.Object3D;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  headGroup: THREE.Object3D;
  hips: THREE.Object3D;
  extras: THREE.Object3D[];
  bodyBits: THREE.Object3D[];
}

const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function sharedMat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([color, extras]);
  const hit = MAT_CACHE.get(key);
  if (hit) return hit;
  const created = mat(color, extras);
  created.userData.shared = true;
  MAT_CACHE.set(key, created);
  return created;
}

function markShared(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.userData.shared = true;
  return geo;
}

function lathe(points: Array<[number, number]>, segments = 14): THREE.LatheGeometry {
  const geo = new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
    segments,
  );
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

function sculptHead(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 18, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y < -0.02) {
      const t = Math.min(1, (-0.02 - y) / 0.98);
      x *= 1 - t * 0.28;
      z *= 1 - t * 0.1;
      y -= t * 0.04;
    }
    if (z > 0.15 && y < 0.2 && y > -0.35) z *= 1.06;
    if (z < -0.15) z *= 0.92;
    if (y > 0.5) {
      x *= 0.97;
      z *= 0.96;
    }
    if (Math.abs(x) > 0.52 && y > -0.2 && y < 0.28) x *= 1.05;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return markShared(geo);
}

const UNIT_BOX = markShared(new THREE.BoxGeometry(1, 1, 1));
const UNIT_SPHERE = markShared(new THREE.SphereGeometry(1, 14, 12));
const UNIT_TORUS = markShared(new THREE.TorusGeometry(1, 0.16, 7, 16));
const HEAD_GEO = sculptHead();
const TORSO_GEO = lathe([
  [0.04, 0.0],
  [0.16, 0.03],
  [0.185, 0.12],
  [0.155, 0.26],
  [0.15, 0.38],
  [0.19, 0.5],
  [0.21, 0.58],
  [0.13, 0.64],
  [0.04, 0.66],
]);
const PUFF_GEO = lathe([
  [0.05, 0.0],
  [0.2, 0.04],
  [0.24, 0.14],
  [0.22, 0.24],
  [0.25, 0.34],
  [0.23, 0.44],
  [0.26, 0.54],
  [0.18, 0.62],
  [0.05, 0.66],
]);
const SKIRT_GEO = lathe(
  [
    [0.13, 0.42],
    [0.16, 0.28],
    [0.22, 0.12],
    [0.26, 0.0],
  ],
  14,
);
const DRESS_GEO = lathe([
  [0.04, 0.0],
  [0.15, 0.04],
  [0.17, 0.16],
  [0.145, 0.3],
  [0.16, 0.44],
  [0.19, 0.56],
  [0.12, 0.64],
  [0.04, 0.66],
]);

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...extras });
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_BOX, material);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = false;
  return m;
}

export function disposeCharacter(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry?.userData.shared) mesh.geometry?.dispose();
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      if (!material.userData.shared) materials.add(material);
    }
  });
  for (const material of materials) material.dispose();
}

function ball(
  radius: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  sy = 1,
  sx = 1,
  sz = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_SPHERE, material);
  m.scale.set(radius * sx, radius * sy, radius * sz);
  m.position.set(x, y, z);
  m.castShadow = false;
  return m;
}

const limbCache = new Map<string, THREE.CapsuleGeometry>();

function limb(radius: number, length: number, material: THREE.Material, y: number): THREE.Mesh {
  const key = `${radius.toFixed(3)}:${length.toFixed(3)}`;
  let geo = limbCache.get(key);
  if (!geo) {
    geo = new THREE.CapsuleGeometry(radius, length, 4, 10);
    geo.userData.shared = true;
    limbCache.set(key, geo);
  }
  const m = new THREE.Mesh(geo, material);
  m.position.set(0, y, 0);
  m.castShadow = radius >= 0.045;
  return m;
}

function hand(skin: THREE.Material, side: number): THREE.Group {
  const g = new THREE.Group();
  g.add(ball(0.048, skin, 0, 0, 0.012, 0.72, 0.95, 1.2));
  g.add(ball(0.018, skin, side * 0.046, -0.002, 0.028, 1.35, 0.75, 0.75));
  for (let i = 0; i < 3; i++) {
    const finger = limb(0.011, 0.038, skin, 0);
    finger.position.set((i - 1) * 0.018, -0.034, 0.03);
    finger.rotation.x = 0.85;
    g.add(finger);
  }
  return g;
}

function mergeRigid(group: THREE.Object3D, skip: THREE.Object3D[] = []): void {
  mergeRigidChildren(group, new Set(skip));
}

function mergeBodyBits(root: THREE.Group, bits: THREE.Object3D[]): THREE.Object3D[] {
  const meshes = bits.filter((bit): bit is THREE.Mesh => (bit as THREE.Mesh).isMesh);
  if (meshes.length < 2) return bits;
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const locals = new Map<THREE.Mesh, THREE.Matrix4>();
  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    locals.set(mesh, new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
  }
  const merged = mergeMeshes(meshes, (mesh) => locals.get(mesh)!);
  if (!merged.length) return bits;
  for (const mesh of meshes) mesh.parent?.remove(mesh);
  const next: THREE.Object3D[] = [];
  for (const mesh of merged) {
    mesh.userData.restY = 0;
    mesh.castShadow = false;
    root.add(mesh);
    next.push(mesh);
  }
  return next;
}

export function createCharacter(style: CharacterStyle, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const look = LOOKS[style];
  const localMat = (color: number, extras: THREE.MeshStandardMaterialParameters = {}) => sharedMat(color, extras);
  const skin = localMat(look.skin);
  const shirt = style === 'dealer_face' ? mat(look.shirt) : localMat(look.shirt);
  const pants = localMat(look.pants);
  const hairMat = localMat(look.hair);
  const accent = localMat(look.accent, { metalness: look.metal ? 0.55 : 0.08, roughness: 0.42 });
  const dark = localMat(0x161616);
  const white = localMat(0xf7f2e8);
  const shoeMat = localMat(look.heels ? 0x1c1016 : 0x1c1c1c);
  const lip = localMat(0x7a3838);
  const iris = localMat(look.iris ?? 0x2a2218);

  const body = look.bulk / 0.5;
  const shoulder = 0.22 * body * (look.puff ? 1.38 : 1);
  const hipW = body * (style === 'buyer' ? 0.32 : style === 'worker' ? 0.4 : 0.38);
  const torsoW = body * (look.puff ? 1.08 : style === 'worker' ? 0.92 : 1);
  const torsoD = body * (look.puff ? 1.02 : style === 'worker' ? 0.82 : 0.84);

  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  g.add(hips);
  hips.add(ball(0.145, look.skirt ? localMat(0x9a2e62) : pants, 0, 0.02, 0, 0.7, body * 1.08, 0.88));

  const torso = new THREE.Mesh(look.puff ? PUFF_GEO : look.skirt ? DRESS_GEO : TORSO_GEO, shirt);
  torso.scale.set(torsoW, look.puff ? 1.04 : 0.98, torsoD);
  torso.position.set(0, 0.94, 0);
  torso.castShadow = true;
  g.add(torso);

  const bodyBits: THREE.Object3D[] = [];
  const addBit = (obj: THREE.Object3D) => {
    obj.userData.restY = obj.position.y;
    g.add(obj);
    bodyBits.push(obj);
  };

  if (look.puff) {
    addBit(ball(0.12, shirt, -shoulder * 0.72, 1.42, 0, 0.78, 1.1, 0.95));
    addBit(ball(0.12, shirt, shoulder * 0.72, 1.42, 0, 0.78, 1.1, 0.95));
    addBit(ball(0.1, shirt, 0, 1.5, -0.02, 0.45, 1.2, 0.9));
  }

  if (look.hood) {
    addBit(box(0.16, 0.12, 0.04, shirt, 0, 1.1, 0.145));
    addBit(ball(0.02, accent, -0.038, 1.22, 0.155, 1.7, 0.45, 0.45));
    addBit(ball(0.02, accent, 0.038, 1.22, 0.155, 1.7, 0.45, 0.45));
  }

  if (look.collar) {
    addBit(box(0.13, 0.04, 0.045, localMat(0xe8e2d4), -0.055, 1.5, 0.11));
    addBit(box(0.13, 0.04, 0.045, localMat(0xe8e2d4), 0.055, 1.5, 0.11));
    addBit(box(0.3, 0.05, 0.18, localMat(0x1a1a1a), 0, 0.98, 0));
    addBit(box(0.09, 0.11, 0.025, accent, -0.18, 1.4, 0.09));
    addBit(box(0.09, 0.11, 0.025, accent, 0.18, 1.4, 0.09));
  }

  addBit(limb(0.048, 0.08, skin, 1.54));

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.7, 0.02);
  g.add(headGroup);

  const headR = style === 'buyer' ? 0.162 : style === 'rival' ? 0.176 : style === 'worker' ? 0.164 : 0.17;
  const head = new THREE.Mesh(HEAD_GEO, skin);
  head.scale.set(headR * 0.94, headR * 1.14, headR * 0.98);
  head.position.set(0, 0.02, 0.012);
  head.castShadow = true;
  headGroup.add(head);
  headGroup.add(ball(0.032, skin, -headR * 0.92, 0.0, -0.008, 1.25, 0.7, 0.55));
  headGroup.add(ball(0.032, skin, headR * 0.92, 0.0, -0.008, 1.25, 0.7, 0.55));

  const eyeY = 0.03;
  const eyeZ = headR * 0.86;
  headGroup.add(ball(0.042, white, -0.052, eyeY, eyeZ, 1.05, 1.2, 0.7));
  headGroup.add(ball(0.042, white, 0.052, eyeY, eyeZ, 1.05, 1.2, 0.7));
  headGroup.add(ball(0.02, iris, -0.052, eyeY, eyeZ + 0.022));
  headGroup.add(ball(0.02, iris, 0.052, eyeY, eyeZ + 0.022));
  headGroup.add(ball(0.011, dark, -0.052, eyeY, eyeZ + 0.032));
  headGroup.add(ball(0.011, dark, 0.052, eyeY, eyeZ + 0.032));
  headGroup.add(box(0.058, 0.014, 0.016, hairMat, -0.05, eyeY + 0.04, eyeZ + 0.008));
  headGroup.add(box(0.058, 0.014, 0.016, hairMat, 0.05, eyeY + 0.04, eyeZ + 0.008));
  headGroup.add(ball(0.02, skin, 0, -0.006, eyeZ + 0.034, 0.85, 0.7, 1.2));
  headGroup.add(box(0.05, 0.012, 0.014, lip, 0, -0.05, eyeZ + 0.018));
  headGroup.add(box(0.038, 0.008, 0.012, lip, 0, -0.064, eyeZ + 0.014));
  if (style === 'buyer') headGroup.add(box(0.028, 0.008, 0.01, lip, 0.012, -0.048, eyeZ + 0.02));

  const sleeve = look.sleeves ? shirt : skin;
  const armR0 = look.puff ? 0.07 : style === 'buyer' ? 0.046 : 0.054;
  const armL = new THREE.Group();
  armL.position.set(-(shoulder + 0.01), 1.44, 0);
  armL.add(ball(0.068, sleeve, 0, 0.012, 0, 0.85, 1.05, 0.95));
  armL.add(limb(armR0, 0.22, sleeve, -0.14));
  const foreL = new THREE.Group();
  foreL.position.set(0, -0.3, 0);
  foreL.add(ball(armR0 * 0.92, sleeve, 0, 0, 0));
  foreL.add(limb(armR0 * 0.86, 0.2, sleeve, -0.12));
  const handL = hand(skin, -1);
  handL.position.set(0, -0.27, 0.012);
  foreL.add(handL);
  armL.add(foreL);
  g.add(armL);

  const armR = new THREE.Group();
  armR.position.set(shoulder + 0.01, 1.44, 0);
  armR.add(ball(0.068, sleeve, 0, 0.012, 0, 0.85, 1.05, 0.95));
  armR.add(limb(armR0, 0.22, sleeve, -0.14));
  const foreR = new THREE.Group();
  foreR.position.set(0, -0.3, 0);
  foreR.add(ball(armR0 * 0.92, sleeve, 0, 0, 0));
  foreR.add(limb(armR0 * 0.86, 0.2, sleeve, -0.12));
  const handR = hand(skin, 1);
  handR.position.set(0, -0.27, 0.012);
  foreR.add(handR);
  armR.add(foreR);
  g.add(armR);

  const thighR = style === 'buyer' ? 0.06 : style === 'rival' ? 0.082 : 0.07;
  const legMat = look.skirt ? localMat(0x3a2030) : pants;
  const legL = new THREE.Group();
  legL.position.set(-hipW * 0.4, 0, 0);
  legL.add(limb(thighR, 0.24, legMat, -0.15));
  const shinL = new THREE.Group();
  shinL.position.set(0, -0.34, 0);
  shinL.add(ball(thighR * 0.9, legMat, 0, 0, 0));
  shinL.add(limb(thighR * 0.82, 0.22, legMat, -0.14));
  const shoeL = look.heels
    ? box(0.06, 0.055, 0.16, shoeMat, 0, -0.3, 0.035)
    : box(0.09, 0.055, 0.18, shoeMat, 0, -0.3, 0.04);
  if (look.heels) shinL.add(box(0.03, 0.08, 0.03, shoeMat, 0, -0.34, -0.03));
  shinL.add(shoeL);
  legL.add(shinL);
  hips.add(legL);

  const legR = new THREE.Group();
  legR.position.set(hipW * 0.4, 0, 0);
  legR.add(limb(thighR, 0.24, legMat, -0.15));
  const shinR = new THREE.Group();
  shinR.position.set(0, -0.34, 0);
  shinR.add(ball(thighR * 0.9, legMat, 0, 0, 0));
  shinR.add(limb(thighR * 0.82, 0.22, legMat, -0.14));
  const shoeR = look.heels
    ? box(0.06, 0.055, 0.16, shoeMat, 0, -0.3, 0.035)
    : box(0.09, 0.055, 0.18, shoeMat, 0, -0.3, 0.04);
  if (look.heels) shinR.add(box(0.03, 0.08, 0.03, shoeMat, 0, -0.34, -0.03));
  shinR.add(shoeR);
  legR.add(shinR);
  hips.add(legR);

  const extras: THREE.Object3D[] = [];
  const add = (obj: THREE.Object3D) => {
    obj.userData.restY = obj.position.y;
    g.add(obj);
    extras.push(obj);
    bodyBits.push(obj);
  };
  const addHead = (obj: THREE.Object3D) => {
    headGroup.add(obj);
    extras.push(obj);
  };

  if (look.hood) {
    addHead(ball(0.22, shirt, 0, 0.09, -0.04, 1.05, 1.12, 1.05));
    addHead(ball(0.125, shirt, 0, -0.13, -0.14, 0.78, 1.08, 0.82));
    addHead(ball(0.075, shirt, -0.135, -0.02, -0.045, 1.2, 0.72, 0.72));
    addHead(ball(0.075, shirt, 0.135, -0.02, -0.045, 1.2, 0.72, 0.72));
  } else if (!look.hat) {
    addHead(ball(headR * 1.14, hairMat, 0, 0.1, -0.02, 0.86, 1.08, 1.04));
    addHead(ball(0.062, hairMat, -0.1, -0.005, -0.03, 1.25, 0.85, 0.85));
    addHead(ball(0.062, hairMat, 0.1, -0.005, -0.03, 1.25, 0.85, 0.85));
    if (style === 'buyer') {
      addHead(ball(0.07, hairMat, 0.03, 0.13, -0.06, 0.8, 1.2, 1));
      addHead(ball(0.045, hairMat, -0.08, 0.08, -0.04, 0.9, 1, 0.9));
    }
    if (style === 'worker') {
      addHead(ball(0.07, hairMat, -0.12, -0.1, -0.01, 1.85, 0.72, 0.75));
      addHead(ball(0.07, hairMat, 0.12, -0.1, -0.01, 1.85, 0.72, 0.75));
      addHead(ball(0.058, hairMat, 0, 0.11, -0.09, 0.78, 1.15, 0.85));
    }
  } else {
    addHead(ball(headR * 0.94, hairMat, 0, 0.012, -0.058, 0.34, 1.02, 0.8));
  }

  if (look.hat === 'cap') {
    addHead(ball(0.19, accent, 0, 0.15, -0.012, 0.55, 1.08, 1.06));
    addHead(box(0.15, 0.02, 0.13, accent, 0, 0.1, 0.15));
  } else if (look.hat === 'beanie') {
    addHead(ball(0.196, accent, 0, 0.1, -0.01, 0.78, 1.1, 1.08));
    addHead(ball(0.038, accent, 0, 0.2, -0.006));
    addHead(box(0.24, 0.04, 0.22, accent, 0, 0.02, 0.01));
  } else if (look.hat === 'cop') {
    addHead(ball(0.2, localMat(0x121820), 0, 0.16, -0.012, 0.52, 1.08, 1.04));
    addHead(box(0.21, 0.022, 0.12, localMat(0x121820), 0, 0.11, 0.14));
    addHead(box(0.052, 0.034, 0.018, localMat(0xd4af37, { metalness: 0.7 }), 0, 0.12, 0.15));
  }

  if (look.chain) {
    const chain = new THREE.Mesh(UNIT_TORUS, localMat(0xe0c15a, { metalness: 0.85, roughness: 0.25 }));
    chain.scale.setScalar(0.105);
    chain.position.set(0, 1.42, 0.13);
    chain.rotation.x = Math.PI / 2.4;
    add(chain);
  }

  if (look.badge) {
    add(box(0.062, 0.076, 0.018, localMat(0xd4af37, { metalness: 0.8, roughness: 0.3 }), 0.13, 1.3, 0.155));
  }

  if (look.fur) {
    add(ball(0.21, localMat(0xd2c4ae, { roughness: 0.95 }), 0, 1.47, 0.015, 0.3, 1.18, 0.88));
  }

  if (look.skirt) {
    const skirt = new THREE.Mesh(SKIRT_GEO, localMat(0x9a2e62));
    skirt.scale.set(body * 1.7, 1.34, body * 1.55);
    skirt.position.set(0, 0.54, 0);
    add(skirt);
  }

  if (style === 'player') {
    add(box(0.24, 0.13, 0.09, localMat(0x243044), 0, 1.0, -0.14));
  }

  if (style === 'clerk') {
    add(box(0.26, 0.34, 0.035, localMat(0xe4dccb), 0, 1.14, 0.145));
  }

  if (style === 'buyer') {
    torso.rotation.x = 0.18;
    headGroup.rotation.x = 0.1;
    headGroup.rotation.z = -0.06;
  }

  g.scale.setScalar(scale);
  mergeRigid(headGroup);
  mergeRigid(handL);
  mergeRigid(handR);
  mergeRigid(foreL);
  mergeRigid(foreR);
  mergeRigid(armL, [foreL]);
  mergeRigid(armR, [foreR]);
  mergeRigid(shinL);
  mergeRigid(shinR);
  mergeRigid(legL, [shinL]);
  mergeRigid(legR, [shinR]);
  const keepShirt = (mesh: THREE.Mesh) => style === 'dealer_face' && mesh.material === shirt;
  bakeVertexColored(headGroup, keepShirt);
  bakeVertexColored(handL);
  bakeVertexColored(handR);
  bakeVertexColored(foreL);
  bakeVertexColored(foreR);
  bakeVertexColored(armL, (mesh) => mesh.parent !== armL || keepShirt(mesh));
  bakeVertexColored(armR, (mesh) => mesh.parent !== armR || keepShirt(mesh));
  bakeVertexColored(shinL);
  bakeVertexColored(shinR);
  bakeVertexColored(legL, (mesh) => mesh.parent !== legL);
  bakeVertexColored(legR, (mesh) => mesh.parent !== legR);
  const mergedBits = mergeBodyBits(g, bodyBits);
  bodyBits.length = 0;
  bodyBits.push(...mergedBits);
  bakeVertexColored(g, (mesh) => mesh === torso || mesh.parent !== g || keepShirt(mesh));
  const liveBits = g.children.filter((child) => (child as THREE.Mesh).isMesh && child !== torso);
  for (const bit of liveBits) bit.userData.restY = bit.position.y;
  bodyBits.length = 0;
  bodyBits.push(...liveBits);
  extras.length = 0;
  extras.push(...liveBits);
  const parts: Parts = { armL, armR, foreL, foreR, legL, legR, shinL, shinR, torso, head, headGroup, hips, extras, bodyBits };
  g.userData.restArmY = 1.44;
  g.userData.parts = parts;
  g.userData.style = style;
  g.userData.idle = Math.random() * 10;
  g.userData.restHeadY = headGroup.position.y;
  g.userData.restTorsoY = torso.position.y;
  g.userData.restHipY = hips.position.y;
  g.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.castShadow = mesh === torso || mesh === head;
  });
  return g;
}

export function animateWalk(mesh: THREE.Group, t: number, moving: boolean, crouch = false): void {
  const parts = mesh.userData.parts as Parts | undefined;
  if (!parts) return;
  const style = (mesh.userData.style as CharacterStyle) ?? 'wanderer';
  const idle = (mesh.userData.idle as number) ?? 0;
  const twitch = style === 'buyer' ? Math.sin(t * 18 + idle) * 0.08 : 0;
  const pace = style === 'buyer' ? 13 : style === 'worker' ? 11 : 10;
  const swing = moving ? Math.sin(t * pace) * (crouch ? 0.28 : style === 'worker' ? 0.34 : 0.58) : Math.sin(t * 1.6 + idle) * 0.06;
  const crouchLean = crouch ? 1 : 0;
  parts.armL.rotation.x = swing + twitch - crouchLean * 0.62;
  parts.armR.rotation.x = -swing - twitch - crouchLean * 0.62;
  parts.foreL.rotation.x = moving ? -0.45 - Math.max(0, swing) * 0.5 : -0.2 - crouchLean * 0.55;
  parts.foreR.rotation.x = moving ? -0.45 - Math.max(0, -swing) * 0.5 : -0.2 - crouchLean * 0.55;
  parts.legL.rotation.x = -swing * 0.9 - crouchLean * 1.12;
  parts.legR.rotation.x = swing * 0.9 - crouchLean * 1.12;
  parts.shinL.rotation.x = crouchLean * 1.42 + (moving ? Math.max(0, swing) * 0.55 : 0.06);
  parts.shinR.rotation.x = crouchLean * 1.42 + (moving ? Math.max(0, -swing) * 0.55 : 0.06);

  const restHead = (mesh.userData.restHeadY as number) ?? 1.7;
  const restTorso = (mesh.userData.restTorsoY as number) ?? 0.94;
  const restHip = (mesh.userData.restHipY as number) ?? 0.92;
  const restArm = (mesh.userData.restArmY as number) ?? 1.44;
  const drop = crouchLean * 0.4;
  const bob = moving ? Math.abs(Math.sin(t * pace)) * 0.03 : Math.sin(t * 1.7 + idle) * 0.012;
  parts.headGroup.position.y = restHead - drop + bob;
  parts.torso.position.y = restTorso - drop + bob;
  parts.hips.position.y = restHip - drop;
  parts.armL.position.y = restArm - drop;
  parts.armR.position.y = restArm - drop;
  for (const bit of parts.bodyBits) bit.position.y = ((bit.userData.restY as number) ?? bit.position.y) - drop;
  parts.torso.rotation.x = (style === 'buyer' ? 0.18 : 0) + crouchLean * 0.34;
  parts.headGroup.rotation.x = (style === 'buyer' ? 0.1 : 0) - crouchLean * 0.16;

  parts.headGroup.rotation.y = style === 'buyer' ? Math.sin(t * 9 + idle) * 0.2 : Math.sin(t * 0.7 + idle) * 0.07;
  parts.torso.rotation.z = moving ? Math.sin(t * pace) * 0.04 : Math.sin(t * 1.2 + idle) * 0.02;

  if (!moving && (style === 'dealer_face' || style === 'rival' || style === 'clerk')) {
    parts.armL.rotation.z = 0.18;
    parts.armR.rotation.z = -0.78;
    parts.armR.rotation.x = -1.02;
    parts.foreR.rotation.x = -0.9;
  } else if (!moving && style === 'cop_patrol') {
    parts.armL.rotation.z = 0.12;
    parts.armR.rotation.z = -0.12;
  } else if (!moving && style === 'worker') {
    parts.hips.rotation.z = Math.sin(t * 1.4 + idle) * 0.07;
    parts.armL.rotation.z = 0.24;
    parts.armR.rotation.z = -0.1;
  } else if (!moving && style === 'buyer') {
    parts.armL.rotation.z = 0.1 + twitch;
    parts.armR.rotation.z = -0.22;
    parts.hips.rotation.z = 0;
  } else {
    parts.armL.rotation.z = crouchLean * 0.18;
    parts.armR.rotation.z = -crouchLean * 0.18;
    parts.hips.rotation.z = 0;
  }
}

export function attachWeaponMesh(holder: THREE.Group, weapon: string): void {
  const existing = holder.getObjectByName('weapon');
  if (existing) {
    const mesh = existing as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material?.dispose();
    existing.parent?.remove(existing);
  }
  if (weapon === 'fists') return;
  let mesh: THREE.Mesh;
  if (weapon === 'bat') {
    mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6),
      new THREE.MeshStandardMaterial({ color: 0x6a4a28, roughness: 0.7 }),
    );
  } else if (weapon === 'pipe') {
    mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: 0x8a8a8a, metalness: 0.7, roughness: 0.35 }),
    );
  } else if (weapon === 'knife') {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.45, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.8, roughness: 0.25 }),
    );
  } else if (weapon === 'shotgun') {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.1, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1c, metalness: 0.35, roughness: 0.55 }),
    );
  } else if (weapon === 'smg') {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.16, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x2a3034, metalness: 0.55, roughness: 0.4 }),
    );
  } else {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.12, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 }),
    );
  }
  mesh.name = 'weapon';
  mesh.castShadow = false;
  const parts = holder.userData.parts as { foreR?: THREE.Object3D } | undefined;
  const hand = parts?.foreR ?? holder;
  mesh.position.set(0.02, -0.28, 0.06);
  mesh.rotation.x = weapon === 'pistol' || weapon === 'shotgun' || weapon === 'smg' ? Math.PI / 2 : 0.9;
  hand.add(mesh);
}

const LOOKS: Record<
  CharacterStyle,
  {
    skin: number;
    shirt: number;
    pants: number;
    hair: number;
    accent: number;
    bulk: number;
    iris?: number;
    hood?: boolean;
    hat?: 'cap' | 'beanie' | 'cop';
    chain?: boolean;
    badge?: boolean;
    fur?: boolean;
    heels?: boolean;
    skirt?: boolean;
    puff?: boolean;
    sleeves?: boolean;
    metal?: boolean;
    collar?: boolean;
  }
> = {
  player: {
    skin: 0xc48458,
    shirt: 0x35506c,
    pants: 0x2a3444,
    hair: 0x1a120c,
    accent: 0xc45a32,
    bulk: 0.52,
    iris: 0x3a2a1c,
    hood: true,
    chain: true,
    sleeves: true,
  },
  wanderer: {
    skin: 0x7a5438,
    shirt: 0x4a556c,
    pants: 0x3a4250,
    hair: 0x1a120c,
    accent: 0x243028,
    bulk: 0.48,
    iris: 0x2a2018,
    hat: 'beanie',
    sleeves: true,
  },
  dealer_face: {
    skin: 0x6a4630,
    shirt: 0x24543c,
    pants: 0x2c3034,
    hair: 0x0a0806,
    accent: 0xc9a227,
    bulk: 0.54,
    iris: 0x241810,
    hood: true,
    chain: true,
    sleeves: true,
    metal: true,
  },
  buyer: {
    skin: 0x9a6e50,
    shirt: 0x5a3a4c,
    pants: 0x3a322c,
    hair: 0x1a120c,
    accent: 0x3a3030,
    bulk: 0.38,
    iris: 0x3a2818,
    sleeves: false,
  },
  cop_patrol: {
    skin: 0xd0aa82,
    shirt: 0x243656,
    pants: 0x1c2838,
    hair: 0x2a2018,
    accent: 0xd4af37,
    bulk: 0.6,
    iris: 0x3a4a5a,
    hat: 'cop',
    badge: true,
    collar: true,
    sleeves: true,
  },
  worker: {
    skin: 0xc08662,
    shirt: 0x8a2854,
    pants: 0x3a2030,
    hair: 0x3a2010,
    accent: 0xc8b8a0,
    bulk: 0.42,
    iris: 0x3a2818,
    fur: true,
    heels: true,
    skirt: true,
    sleeves: true,
  },
  rival: {
    skin: 0x5a3a28,
    shirt: 0x6a1c1c,
    pants: 0x2c1c1c,
    hair: 0x120c08,
    accent: 0x3a3a3a,
    bulk: 0.68,
    iris: 0x241810,
    hat: 'cap',
    chain: true,
    puff: true,
    sleeves: true,
  },
  clerk: {
    skin: 0xd8b898,
    shirt: 0x3f6a42,
    pants: 0x343434,
    hair: 0x3a2a18,
    accent: 0x2a2a2a,
    bulk: 0.46,
    iris: 0x3a4a32,
    hat: 'cap',
    sleeves: true,
  },
  bodega_clerk: {
    skin: 0xc4a07a,
    shirt: 0xc45a2a,
    pants: 0x2a2c30,
    hair: 0x1a120c,
    accent: 0xffd27a,
    bulk: 0.5,
    iris: 0x3a3020,
    hat: 'cap',
    sleeves: true,
  },
  trap_dealer: {
    skin: 0x6a4630,
    shirt: 0x1c1c22,
    pants: 0x141416,
    hair: 0x0c0a08,
    accent: 0x6a1c1c,
    bulk: 0.58,
    iris: 0x241810,
    hat: 'beanie',
    sleeves: true,
    chain: true,
  },
  barber: {
    skin: 0xb88860,
    shirt: 0xd8d2c4,
    pants: 0x1c2430,
    hair: 0x1a1410,
    accent: 0x4aa0d8,
    bulk: 0.48,
    iris: 0x2a3840,
    sleeves: true,
  },
  gun_clerk: {
    skin: 0xc9a07a,
    shirt: 0x4a3028,
    pants: 0x2c3036,
    hair: 0x1c1410,
    accent: 0xc45a2a,
    bulk: 0.52,
    iris: 0x3a3020,
    hat: 'beanie',
    sleeves: true,
    chain: true,
  },
  gang: {
    skin: 0x7a5438,
    shirt: 0x246048,
    pants: 0x2a2e28,
    hair: 0x1a120c,
    accent: 0xc9a227,
    bulk: 0.54,
    iris: 0x2a2018,
    hood: true,
    chain: true,
    sleeves: true,
  },
};
