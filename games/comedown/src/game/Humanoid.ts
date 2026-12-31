import * as THREE from 'three';

export type CharacterStyle =
  | 'player'
  | 'wanderer'
  | 'dealer_face'
  | 'buyer'
  | 'cop_patrol'
  | 'worker'
  | 'rival'
  | 'clerk'
  | 'gang';

interface Parts {
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  extras: THREE.Object3D[];
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
UNIT_BOX.userData.shared = true;

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06, ...extras });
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
  m.castShadow = Math.min(w, h, d) >= 0.16;
  return m;
}

export function disposeCharacter(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry?.userData.shared) mesh.geometry?.dispose();
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) materials.add(material);
  });
  for (const material of materials) material.dispose();
}

export function createCharacter(style: CharacterStyle, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const look = LOOKS[style];
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const localMat = (color: number, extras: THREE.MeshStandardMaterialParameters = {}) => {
    const key = JSON.stringify([color, extras]);
    const hit = cache.get(key);
    if (hit) return hit;
    const created = mat(color, extras);
    cache.set(key, created);
    return created;
  };
  const skin = localMat(look.skin);
  const shirt = localMat(look.shirt);
  const pants = localMat(look.pants);
  const hair = localMat(look.hair);
  const accent = localMat(look.accent, { metalness: look.metal ? 0.55 : 0.08, roughness: 0.45 });

  const torso = box(look.bulk, 0.72, 0.34, shirt, 0, 1.16, 0);
  g.add(torso);
  const head = box(0.32, 0.34, 0.32, skin, 0, 1.7, 0);
  g.add(head);

  const armL = new THREE.Group();
  armL.position.set(-(look.bulk / 2 + 0.1), 1.28, 0);
  const armLMesh = box(0.15, 0.62, 0.15, look.sleeves ? shirt : skin, 0, -0.28, 0);
  armL.add(armLMesh);
  g.add(armL);
  const armR = new THREE.Group();
  armR.position.set(look.bulk / 2 + 0.1, 1.28, 0);
  const armRMesh = box(0.15, 0.62, 0.15, look.sleeves ? shirt : skin, 0, -0.28, 0);
  armR.add(armRMesh);
  g.add(armR);

  const legL = new THREE.Group();
  legL.position.set(-0.14, 0.78, 0);
  legL.add(box(0.18, 0.72, 0.2, pants, 0, -0.36, 0));
  g.add(legL);
  const legR = new THREE.Group();
  legR.position.set(0.14, 0.78, 0);
  legR.add(box(0.18, 0.72, 0.2, pants, 0, -0.36, 0));
  g.add(legR);

  const extras: THREE.Object3D[] = [];
  const add = (obj: THREE.Object3D) => {
    g.add(obj);
    extras.push(obj);
  };

  if (look.hood) {
    add(box(0.4, 0.28, 0.4, shirt, 0, 1.86, -0.02));
    add(box(0.42, 0.18, 0.22, shirt, 0, 1.58, -0.16));
  } else {
    add(box(0.34, 0.12, 0.34, hair, 0, 1.9, 0));
  }

  if (look.hat === 'cap') {
    add(box(0.36, 0.1, 0.36, accent, 0, 1.96, 0));
    add(box(0.28, 0.04, 0.18, accent, 0, 1.92, 0.2));
  } else if (look.hat === 'beanie') {
    add(box(0.36, 0.16, 0.36, accent, 0, 1.96, 0));
  } else if (look.hat === 'cop') {
    add(box(0.38, 0.1, 0.38, localMat(0x121820), 0, 1.96, 0));
    add(box(0.42, 0.04, 0.22, localMat(0x121820), 0, 1.9, 0.16));
    add(box(0.1, 0.06, 0.04, localMat(0xd4af37, { metalness: 0.7 }), 0, 1.96, 0.18));
  }

  if (look.chain) {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 12), localMat(0xe0c15a, { metalness: 0.85, roughness: 0.25 }));
    chain.position.set(0, 1.42, 0.16);
    chain.rotation.x = Math.PI / 2.4;
    add(chain);
  }

  if (look.badge) {
    add(box(0.1, 0.12, 0.03, localMat(0xd4af37, { metalness: 0.8, roughness: 0.3 }), 0.16, 1.28, 0.18));
  }

  if (look.fur) {
    add(box(look.bulk + 0.12, 0.16, 0.4, localMat(0xc8b8a0, { roughness: 0.95 }), 0, 1.48, 0));
  }

  if (look.heels) {
    add(box(0.16, 0.08, 0.28, localMat(0x1a1014), -0.14, 0.04, 0.04));
    add(box(0.16, 0.08, 0.28, localMat(0x1a1014), 0.14, 0.04, 0.04));
  } else {
    add(box(0.18, 0.08, 0.28, localMat(0x1a1a1a), -0.14, 0.04, 0.04));
    add(box(0.18, 0.08, 0.28, localMat(0x1a1a1a), 0.14, 0.04, 0.04));
  }

  if (look.puff) {
    torso.scale.set(1.12, 1.05, 1.2);
  }

  if (style === 'player') {
    add(box(0.5, 0.18, 0.36, localMat(0x243044), 0, 0.86, 0));
    add(box(0.08, 0.22, 0.08, localMat(0xc0c4c8, { metalness: 0.6 }), 0.22, 1.55, 0.12));
  }

  if (style === 'buyer') {
    g.rotation.z = 0.04;
    head.rotation.z = -0.08;
  }

  g.scale.setScalar(scale);
  const parts: Parts = { armL, armR, legL, legR, torso, head, extras };
  g.userData.parts = parts;
  g.userData.style = style;
  g.userData.idle = Math.random() * 10;
  return g;
}

export function animateWalk(mesh: THREE.Group, t: number, moving: boolean): void {
  const parts = mesh.userData.parts as Parts | undefined;
  if (!parts) return;
  const style = (mesh.userData.style as CharacterStyle) ?? 'wanderer';
  const idle = (mesh.userData.idle as number) ?? 0;
  const twitch = style === 'buyer' ? Math.sin(t * 18 + idle) * 0.08 : 0;
  const swing = moving ? Math.sin(t * (style === 'buyer' ? 13 : 10)) * (style === 'worker' ? 0.32 : 0.48) : Math.sin(t * 1.6 + idle) * 0.06;
  parts.armL.rotation.x = swing + twitch;
  parts.armR.rotation.x = -swing - twitch;
  parts.legL.rotation.x = -swing;
  parts.legR.rotation.x = swing;
  parts.head.rotation.y = style === 'buyer' ? Math.sin(t * 9 + idle) * 0.15 : Math.sin(t * 0.7 + idle) * 0.05;
  if (!moving && (style === 'dealer_face' || style === 'rival' || style === 'clerk')) {
    parts.armL.rotation.z = 0.15;
    parts.armR.rotation.z = -0.55;
    parts.armR.rotation.x = -0.8;
  } else {
    parts.armL.rotation.z = 0;
    parts.armR.rotation.z = 0;
  }
  if (style === 'worker' && moving) {
    mesh.position.y = Math.abs(Math.sin(t * 10)) * 0.03;
  }
}

export function attachWeaponMesh(holder: THREE.Group, weapon: string): void {
  const existing = holder.getObjectByName('weapon');
  if (existing) holder.remove(existing);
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
  } else {
    mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.12, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 }),
    );
  }
  mesh.name = 'weapon';
  mesh.position.set(0.42, 1.05, 0.18);
  mesh.rotation.x = weapon === 'pistol' ? Math.PI / 2 : 0.4;
  holder.add(mesh);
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
    hood?: boolean;
    hat?: 'cap' | 'beanie' | 'cop';
    chain?: boolean;
    badge?: boolean;
    fur?: boolean;
    heels?: boolean;
    puff?: boolean;
    sleeves?: boolean;
    metal?: boolean;
  }
> = {
  player: {
    skin: 0xb07850,
    shirt: 0x2c3e55,
    pants: 0x1c2430,
    hair: 0x1a120c,
    accent: 0x8a1e1e,
    bulk: 0.56,
    hood: true,
    chain: true,
    sleeves: true,
  },
  wanderer: {
    skin: 0x6a4a32,
    shirt: 0x3d4558,
    pants: 0x2a2e36,
    hair: 0x1a120c,
    accent: 0x4a5568,
    bulk: 0.54,
    hat: 'beanie',
    sleeves: true,
  },
  dealer_face: {
    skin: 0x5a3a28,
    shirt: 0x1c3a2c,
    pants: 0x161616,
    hair: 0x0a0806,
    accent: 0xc9a227,
    bulk: 0.58,
    hood: true,
    chain: true,
    sleeves: true,
    metal: true,
  },
  buyer: {
    skin: 0x8a6248,
    shirt: 0x4a3040,
    pants: 0x2a2420,
    hair: 0x2a2018,
    accent: 0x3a3030,
    bulk: 0.46,
    sleeves: false,
  },
  cop_patrol: {
    skin: 0xc4a07a,
    shirt: 0x1a2a4a,
    pants: 0x121820,
    hair: 0x2a2018,
    accent: 0xd4af37,
    bulk: 0.6,
    hat: 'cop',
    badge: true,
    sleeves: true,
  },
  worker: {
    skin: 0xb07a5a,
    shirt: 0x7a2048,
    pants: 0x2a1020,
    hair: 0x3a2010,
    accent: 0xc8b8a0,
    bulk: 0.5,
    fur: true,
    heels: true,
    sleeves: true,
  },
  rival: {
    skin: 0x4a3020,
    shirt: 0x5a1414,
    pants: 0x1a1010,
    hair: 0x120c08,
    accent: 0x2a2a2a,
    bulk: 0.64,
    hat: 'cap',
    chain: true,
    puff: true,
    sleeves: true,
  },
  clerk: {
    skin: 0xd0b090,
    shirt: 0x3a5a3a,
    pants: 0x2a2a2a,
    hair: 0x3a2a18,
    accent: 0x222222,
    bulk: 0.52,
    hat: 'cap',
    sleeves: true,
  },
  gang: {
    skin: 0x6a4830,
    shirt: 0x1e4a38,
    pants: 0x1a1c18,
    hair: 0x1a120c,
    accent: 0xc9a227,
    bulk: 0.58,
    hood: true,
    chain: true,
    sleeves: true,
  },
};
