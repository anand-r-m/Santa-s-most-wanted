/**
 * Inverted-hull outline (STYLE.md §4 "B Outline"): every skinned/regular mesh of a character gets a back-face twin,
 * pushed out along smoothed normals in object space, in the outline colour. Characters only; ~1 extra draw call per mesh.
 */
import * as THREE from 'three';

const OUTLINE = '#0A0E20';
/** Outline thickness in model units (the Kenney head cube is ≈ 0.45 wide). Set from settings.json render.outline.thickness. */
const uniforms = { uThickness: { value: 0.016 } };
let material: THREE.MeshBasicMaterial | null = null;

export function setOutlineThickness(t: number): void {
  uniforms.uThickness.value = t;
}

function outlineMaterial(): THREE.MeshBasicMaterial {
  if (material) return material;
  material = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide, fog: false });
  material.name = 'outline';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uThickness = uniforms.uThickness;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uThickness;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uThickness;');
  };
  return material;
}

/** Same positions, normals averaged over coincident vertices, so the hull has no cracks at hard edges. */
export function smoothNormals(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone();
  const pos = g.getAttribute('position');
  const nrm = new Float32Array(pos.count * 3);
  const sums = new Map<string, number[]>();
  const key = (i: number): string => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const n0 = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sums.get(k) ?? [0, 0, 0];
    s[0]! += n0.getX(i); s[1]! += n0.getY(i); s[2]! += n0.getZ(i);
    sums.set(k, s);
  }
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(key(i))!;
    const l = Math.hypot(s[0]!, s[1]!, s[2]!) || 1;
    nrm[i * 3] = s[0]! / l; nrm[i * 3 + 1] = s[1]! / l; nrm[i * 3 + 2] = s[2]! / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return g;
}

export function addOutline(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.visible && !o.userData.noOutline && (o as THREE.Mesh).geometry.getAttribute('normal')) meshes.push(o as THREE.Mesh);
  });
  for (const m of meshes) {
    const geo = smoothNormals(m.geometry);
    const sk = m as THREE.SkinnedMesh;
    const hull: THREE.Mesh = sk.isSkinnedMesh ? new THREE.SkinnedMesh(geo, outlineMaterial()) : new THREE.Mesh(geo, outlineMaterial());
    if (sk.isSkinnedMesh) (hull as THREE.SkinnedMesh).bind(sk.skeleton, sk.bindMatrix);
    hull.name = `${m.name}_outline`;
    hull.userData.outline = true;
    hull.frustumCulled = m.frustumCulled;
    hull.position.copy(m.position); hull.quaternion.copy(m.quaternion); hull.scale.copy(m.scale);
    m.parent?.add(hull);
  }
}
