import * as THREE from 'three';

export interface HumanoidColors {
  skin: number;
  shirt: number;
  pants: number;
  hair?: number;
}

export function createHumanoid(colors: HumanoidColors, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.7 });
  const shirt = new THREE.MeshStandardMaterial({ color: colors.shirt, roughness: 0.75 });
  const pants = new THREE.MeshStandardMaterial({ color: colors.pants, roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: colors.hair ?? 0x1a120c, roughness: 0.85 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.32), shirt);
  torso.position.y = 1.15;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skin);
  head.position.y = 1.68;
  head.castShadow = true;
  g.add(head);

  const hairMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), hair);
  hairMesh.position.y = 1.86;
  g.add(hairMesh);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), shirt);
  armL.position.set(-0.38, 1.12, 0);
  armL.castShadow = true;
  g.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.38;
  g.add(armR);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 0.18), pants);
  legL.position.set(-0.14, 0.4, 0);
  legL.castShadow = true;
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.14;
  g.add(legR);

  g.scale.setScalar(scale);
  g.userData.parts = { armL, armR, legL, legR, torso, head };
  return g;
}

export function animateWalk(mesh: THREE.Group, t: number, moving: boolean): void {
  const parts = mesh.userData.parts as
    | { armL: THREE.Mesh; armR: THREE.Mesh; legL: THREE.Mesh; legR: THREE.Mesh }
    | undefined;
  if (!parts) return;
  const swing = moving ? Math.sin(t * 10) * 0.45 : 0;
  parts.armL.rotation.x = swing;
  parts.armR.rotation.x = -swing;
  parts.legL.rotation.x = -swing;
  parts.legR.rotation.x = swing;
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
