import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function attributeKey(geo: THREE.BufferGeometry): string {
  return Object.keys(geo.attributes).sort().join(',');
}

function prepareGeometry(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  geo.applyMatrix4(matrix);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) {
    const count = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

function mergeBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 1) return geos[0]!;
  const merged = mergeGeometries(geos, false);
  if (merged) {
    for (const geo of geos) geo.dispose();
    return merged;
  }
  return null;
}

export function mergeMeshes(
  meshes: THREE.Mesh[],
  matrixFor: (mesh: THREE.Mesh) => THREE.Matrix4,
): THREE.Mesh[] {
  const buckets = new Map<string, { material: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  for (const mesh of meshes) {
    if (Array.isArray(mesh.material)) continue;
    const geo = prepareGeometry(mesh.geometry, matrixFor(mesh));
    const key = `${mesh.material.uuid}|${attributeKey(geo)}|${mesh.castShadow ? 1 : 0}`;
    const bucket = buckets.get(key) ?? {
      material: mesh.material,
      geos: [],
      cast: false,
      receive: false,
    };
    bucket.geos.push(geo);
    bucket.cast = bucket.cast || mesh.castShadow;
    bucket.receive = bucket.receive || mesh.receiveShadow;
    buckets.set(key, bucket);
  }

  const out: THREE.Mesh[] = [];
  for (const bucket of buckets.values()) {
    const merged = mergeBucket(bucket.geos);
    if (!merged) {
      for (const geo of bucket.geos) {
        const mesh = new THREE.Mesh(geo, bucket.material);
        mesh.castShadow = bucket.cast;
        mesh.receiveShadow = bucket.receive;
        out.push(mesh);
      }
      continue;
    }
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    out.push(mesh);
  }
  return out;
}

export function bakeMeshesVertexColored(meshes: THREE.Mesh[], matrixFor: (mesh: THREE.Mesh) => THREE.Matrix4): THREE.Mesh | null {
  if (meshes.length === 0) return null;
  if (meshes.length === 1) return meshes[0]!;
  const geos: THREE.BufferGeometry[] = [];
  for (const mesh of meshes) {
    const geo = prepareGeometry(mesh.geometry, matrixFor(mesh));
    const color = (mesh.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geos.push(geo);
  }
  const merged = mergeGeometries(geos, false);
  for (const geo of geos) geo.dispose();
  if (!merged) return null;
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.08,
  });
  const baked = new THREE.Mesh(merged, material);
  baked.castShadow = meshes.some((mesh) => mesh.castShadow);
  baked.receiveShadow = meshes.some((mesh) => mesh.receiveShadow);
  return baked;
}

const bakedGeoCache = new Map<string, THREE.BufferGeometry>();
const bakedMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.7,
  metalness: 0.05,
});
bakedMaterial.userData.shared = true;

function prepareIndexed(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geo = source.clone();
  geo.applyMatrix4(matrix);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) {
    const count = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!geo.index) {
    const count = geo.attributes.position.count;
    const index = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) index[i] = i;
    geo.setIndex(new THREE.BufferAttribute(index, 1));
  }
  return geo;
}

export function bakeVertexColored(
  group: THREE.Object3D,
  skipMesh: (mesh: THREE.Mesh) => boolean = () => false,
  cacheKey?: string,
): THREE.Mesh | null {
  const meshes: THREE.Mesh[] = [];
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || skipMesh(mesh)) return;
    meshes.push(mesh);
  });
  if (meshes.length < 2) return null;

  const cached = cacheKey ? bakedGeoCache.get(cacheKey) : undefined;
  let merged = cached ?? null;
  if (!merged) {
    group.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const geos: THREE.BufferGeometry[] = [];
    for (const mesh of meshes) {
      mesh.updateMatrixWorld(true);
      const local = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      const geo = prepareIndexed(mesh.geometry, local);
      const color = (mesh.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
      const count = geo.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geos.push(geo);
    }
    merged = mergeGeometries(geos, false);
    if (!merged) return null;
    for (const geo of geos) geo.dispose();
    if (cacheKey) {
      merged.userData.shared = true;
      bakedGeoCache.set(cacheKey, merged);
    }
  }
  for (const mesh of meshes) {
    mesh.parent?.remove(mesh);
    if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
  }
  const baked = new THREE.Mesh(merged, bakedMaterial);
  baked.castShadow = false;
  group.add(baked);
  return baked;
}

export function mergeRigidChildren(group: THREE.Object3D, skip: Set<THREE.Object3D> = new Set()): void {
  const meshes: THREE.Mesh[] = [];
  const visit = (obj: THREE.Object3D, isRoot: boolean) => {
    if (!isRoot && skip.has(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material)) meshes.push(mesh);
    for (const child of obj.children) visit(child, false);
  };
  visit(group, true);
  if (meshes.length < 2) return;

  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const baked = meshes.map((mesh) => {
    mesh.updateMatrixWorld(true);
    const local = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    return { mesh, local };
  });

  const merged = mergeMeshes(
    baked.map((item) => item.mesh),
    (mesh) => baked.find((item) => item.mesh === mesh)!.local,
  );
  if (!merged.length) return;

  for (const mesh of meshes) mesh.parent?.remove(mesh);
  for (const child of [...group.children]) {
    if (skip.has(child)) continue;
    if (child.children.length === 0 && !(child as THREE.Mesh).isMesh) group.remove(child);
  }
  for (const mesh of merged) group.add(mesh);
}
