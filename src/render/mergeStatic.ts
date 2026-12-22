/**
 * Fewer draw calls: folds the many little meshes of a procedural model into one mesh per material. Plain flat-shaded
 * colours all share one vertex-coloured material. Only for models whose inside nobody animates or looks up by name.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const shared = new Map<THREE.Side, THREE.MeshLambertMaterial>();

function vertexColoured(side: THREE.Side): THREE.MeshLambertMaterial {
  let m = shared.get(side);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side });
    m.name = 'merged';
    shared.set(side, m);
  }
  return m;
}

/** A plain opaque colour: no texture, glow or shader patch. */
function plain(m: THREE.Material): m is THREE.MeshLambertMaterial {
  const l = m as THREE.MeshLambertMaterial;
  return l.isMeshLambertMaterial && l.flatShading && !l.transparent && !l.map && !l.vertexColors && l.emissive.getHex() === 0 && !Object.hasOwn(l, 'onBeforeCompile');
}

/** One mesh's geometry in `root` space, reduced to what its material needs. `color` = bake it into the vertices. */
export function bakeGeometry(mesh: THREE.Mesh, toRoot: THREE.Matrix4, color?: THREE.Color): THREE.BufferGeometry {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const name of Object.keys(src.attributes)) if (name !== 'position' && name !== 'normal' && (color || name !== 'uv')) src.deleteAttribute(name);
  src.applyMatrix4(toRoot);
  if (color) {
    const n = src.getAttribute('position').count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(c, i * 3);
    src.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return src;
}

export function mergeStatic(root: THREE.Object3D): void {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  const groups = new Map<string, { material: THREE.Material; bake: boolean; like: THREE.Mesh; meshes: THREE.Mesh[] }>();
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.Material;
    if (!m.isMesh || m === root || m.children.length || Array.isArray(m.material) || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (m.renderOrder !== 0 || m.matrixWorld.determinant() <= 0 || !m.geometry.getAttribute('normal')) return;
    const bake = plain(mat);
    const key = `${bake ? `plain${mat.side}` : `${mat.uuid}${'uv' in m.geometry.attributes}`}|${m.castShadow}|${m.receiveShadow}`;
    const g = groups.get(key) ?? { material: bake ? vertexColoured(mat.side) : mat, bake, like: m, meshes: [] };
    g.meshes.push(m);
    groups.set(key, g);
  });
  for (const g of groups.values()) {
    if (g.meshes.length < 2) continue;
    const geos = g.meshes.map((m) => bakeGeometry(m, m4.multiplyMatrices(inv, m.matrixWorld), g.bake ? (m.material as THREE.MeshLambertMaterial).color : undefined));
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;
    const merged = new THREE.Mesh(geo, g.material);
    merged.name = 'merged';
    merged.castShadow = g.like.castShadow;
    merged.receiveShadow = g.like.receiveShadow;
    for (const m of g.meshes) m.removeFromParent();
    root.add(merged);
  }
}
