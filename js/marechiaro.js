import * as THREE from 'three';

// Mesh statiche esportate da Blender. Le animazioni restano sui perni del gioco.
const geometries = new Map();
const url = new URL('../assets/marechiaro/campione.meshbin', import.meta.url);
url.search = new URL(import.meta.url).search;

try {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.arrayBuffer();
  const view = new DataView(data);
  if (view.getUint32(0, false) !== 0x49514731) throw new Error('Formato delle mesh sconosciuto');
  const headerSize = view.getUint32(4, true);
  const chunks = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, headerSize)));
  const start = 8 + headerSize;
  const decoded = new Map();
  for (const [name, chunk] of Object.entries(chunks)) {
    const { count, indices, scale, pos, normal, color, index } = chunk;
    const coordinates = new Int16Array(data, start + pos, count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(coordinates, value => value * scale), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(data, start + normal, count * 3), 3, true));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(data, start + color, count * 3), 3, true));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data, start + index, indices), 1));
    decoded.set(name, geometry);
  }
  for (const [name, geometry] of decoded) geometries.set(name, geometry);
} catch (error) {
  console.warn('Le mesh di Marechiaro non sono disponibili. Si usano le forme procedurali.', error);
}

const surface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });

export function artGeometry(name) {
  return geometries.get(name);
}

export function assignArt(mesh, name) {
  const geometry = artGeometry(name);
  if (!geometry) return false;
  mesh.geometry = geometry;
  mesh.material = surface;
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scale.set(1, 1, 1);
  return true;
}

export function replaceArt(parent, name, keep) {
  const meshes = parent.children.filter(child => child.isMesh && child !== keep);
  const first = meshes[0];
  if (!first || !assignArt(first, name)) return null;
  for (const mesh of meshes.slice(1)) mesh.visible = false;
  return first;
}

const flexibleGeometries = new Map();

export function attachArtCloth(upper, lower, name, joint) {
  let geometry = flexibleGeometries.get(name);
  if (!geometry) {
    geometry = artGeometry(name).clone();
    const position = geometry.getAttribute('position');
    const bones = new Uint16Array(position.count * 4);
    const weights = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      const weight = THREE.MathUtils.smoothstep(-position.getY(i), joint - .055, joint + .055);
      bones[i * 4 + 1] = 1;
      weights[i * 4] = 1 - weight;
      weights[i * 4 + 1] = weight;
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += .18;
    flexibleGeometries.set(name, geometry);
  }
  for (const mesh of upper.children) if (mesh.isMesh) mesh.visible = false;
  const cloth = new THREE.SkinnedMesh(geometry, surface);
  cloth.name = name;
  cloth.boundingSphere = geometry.boundingSphere.clone();
  upper.add(cloth);
  upper.updateWorldMatrix(true, true);
  cloth.bind(new THREE.Skeleton([upper, lower]));
  return cloth.skeleton;
}
