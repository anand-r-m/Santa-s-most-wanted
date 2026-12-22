/**
 * Flat silhouette of a character wherever scenery hides it. Each mesh gets a twin that only draws BEHIND what is
 * already in the depth buffer. Draw order: scenery (0) → silhouettes (1) → the characters themselves (2), so a
 * character never triggers its own silhouette. Works for any opaque scenery, instanced or not.
 */
import * as THREE from 'three';
import { EXTERIOR } from '../systems/exteriorConfig';

const materials = new Map<string, THREE.MeshBasicMaterial>();

function silhouetteMaterial(color: string): THREE.MeshBasicMaterial {
  const old = materials.get(color);
  if (old) return old;
  const m = new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false, depthFunc: THREE.GreaterDepth });
  m.name = 'silhouette';
  // Pull the test towards the camera (orthographic: NDC depth is linear), so the ground or a snow bump at the feet doesn't count.
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.z += projectionMatrix[2][2] * ${EXTERIOR.silhouette.biasMeters.toFixed(3)};`);
  };
  materials.set(color, m);
  return m;
}

/** Add silhouettes to a character. The returned meshes can be hidden together (Santa inside a chimney). */
export function addSilhouette(root: THREE.Object3D, color: string): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    m.renderOrder = Math.max(2, m.renderOrder);
    // The outline hull is a second copy of the same shape: no silhouette of its own.
    if (!m.userData.outline) meshes.push(m);
  });
  return meshes.map((m) => {
    const sk = m as THREE.SkinnedMesh;
    const mat = silhouetteMaterial(color);
    const s: THREE.Mesh = sk.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, mat) : new THREE.Mesh(m.geometry, mat);
    if (sk.isSkinnedMesh) (s as THREE.SkinnedMesh).bind(sk.skeleton, sk.bindMatrix);
    s.name = `${m.name}_silhouette`;
    s.userData.outline = true; // hit flash and friends leave helper meshes alone
    s.frustumCulled = m.frustumCulled;
    s.renderOrder = 1;
    s.position.copy(m.position); s.quaternion.copy(m.quaternion); s.scale.copy(m.scale);
    m.parent?.add(s);
    return s;
  });
}
