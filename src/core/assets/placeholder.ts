import * as THREE from 'three';
import type { FallbackDef } from './types';

/** Deterministic colour from an id, so missing assets are recognisable. */
export function hashColor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const hue = ((h >>> 0) % 360) / 360;
  return new THREE.Color().setHSL(hue, 0.6, 0.55).getHex();
}

export function makePlaceholder(id: string, f?: FallbackDef): THREE.Object3D {
  const [w, h, d] = f?.size ?? [0.8, 0.8, 0.8];
  let geo: THREE.BufferGeometry;
  switch (f?.shape ?? 'box') {
    case 'capsule':
      geo = new THREE.CapsuleGeometry(w / 2, Math.max(0.01, h - w), 3, 8);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(w / 2, h, 8);
      break;
    case 'sphere':
      geo = new THREE.SphereGeometry(w / 2, 10, 8);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(w / 2, w / 2, h, 10);
      break;
    default:
      geo = new THREE.BoxGeometry(w, h, d);
  }
  geo.translate(0, h / 2, 0);
  const mat = new THREE.MeshLambertMaterial({ color: f ? f.color : hashColor(id), flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `placeholder:${id}`;
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.placeholder = true;
  return g;
}
