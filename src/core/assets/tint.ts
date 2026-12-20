import * as THREE from 'three';
import type { ModelDef } from './types';

/**
 * Restyle a loaded GLB to the STYLE.md look: flat-shaded Lambert, colours from assets.json tints,
 * emissive per material name. Materials are cached per (asset id, material name) so instances share them.
 */
const cache = new Map<string, THREE.Material>();

function styled(id: string, src: THREE.Material, d: ModelDef): THREE.Material {
  const key = `${id}:${src.name}:${src.uuid}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = src as THREE.MeshStandardMaterial;
  const m = new THREE.MeshLambertMaterial({
    name: src.name,
    map: s.map ?? null,
    color: s.color ? s.color.clone() : new THREE.Color(0xffffff),
    flatShading: true,
    transparent: s.transparent,
    opacity: s.opacity,
    alphaTest: s.alphaTest,
    side: s.side,
    vertexColors: s.vertexColors,
  });
  const tint = d.tints[src.name] ?? d.tints['*'];
  if (tint) m.color.set(tint);
  const em = d.emissive[src.name];
  if (em) {
    m.emissive.set(em.color);
    m.emissiveIntensity = em.intensity;
  }
  cache.set(key, m);
  return m;
}

export function applyMaterialStyle(id: string, root: THREE.Object3D, d: ModelDef): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((mm) => styled(id, mm, d))
      : styled(id, mesh.material, d);
  });
}
