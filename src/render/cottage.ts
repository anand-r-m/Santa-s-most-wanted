/**
 * A village cottage from Holiday-Kit cabin pieces (recipe = the home-screen cabin). Every static piece is baked into ONE mesh
 * (vertex colours carry the roof / wall tint over the shared atlas), so a cottage costs one draw call. Lanterns stay separate (they glow).
 * Local space: origin = footprint centre on the ground, door side = +z.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetRegistry } from '../core/assets/registry';
import { CORNER, FENCE, GABLE, LANTERN, PIECES, ROOF, WREATH, type CottageVariant, type CottagesFile } from '../world/cottageConfig';

export interface CottagePane { x: number; y: number; z: number; /** yaw of the wall's outward normal */ rotY: number }
export interface CottageBulb { x: number; y: number; z: number; color: string }
export interface BuiltCottage {
  root: THREE.Group;
  panes: CottagePane[];
  bulbs: CottageBulb[];
  /** Height of the roof ridge. */
  top: number;
}

const KEEP = ['position', 'normal', 'uv'];

export function buildCottage(assets: AssetRegistry, cfg: CottagesFile, c: CottageVariant): BuiltCottage {
  const u = cfg.unit, k = u / 2, n = c.width;
  const root = new THREE.Group();
  root.name = `cottage:${c.id}`;
  const stage = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  let material: THREE.Material | null = null;
  const white = new THREE.Color('#FFFFFF'), wallTint = new THREE.Color(c.wallTint), roofTint = new THREE.Color(c.roofTint);

  /** Place a kit piece (units of `u`) and bake it into the merged geometry. */
  const bake = (id: string, x: number, y: number, z: number, rotY: number, tint: THREE.Color, scale = 1): void => {
    const inst = assets.create(id);
    inst.root.position.set(x * u, y * u, z * u);
    inst.root.rotation.y = THREE.MathUtils.degToRad(rotY);
    inst.root.scale.multiplyScalar(k * scale);
    stage.add(inst.root);
    stage.updateMatrixWorld(true);
    inst.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // Optimised GLBs store quantised (normalised int) attributes: transforming those in place clamps them, so copy to Float32 first.
      let g = new THREE.BufferGeometry();
      for (const a of KEEP) {
        const src = m.geometry.getAttribute(a);
        if (!src) continue;
        const f = new Float32Array(src.count * src.itemSize);
        for (let i = 0; i < src.count; i++) for (let c = 0; c < src.itemSize; c++) f[i * src.itemSize + c] = src.getComponent(i, c);
        g.setAttribute(a, new THREE.BufferAttribute(f, src.itemSize));
      }
      if (m.geometry.index) g.setIndex(m.geometry.index.clone());
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
      if (g.index) g = g.toNonIndexed();
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(m.matrixWorld);
      const col = new Float32Array(g.attributes.position!.count * 3);
      for (let i = 0; i < col.length; i += 3) { col[i] = tint.r; col[i + 1] = tint.g; col[i + 2] = tint.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geos.push(g);
      material ??= m.material as THREE.Material;
    });
    stage.remove(inst.root);
  };

  const half = n / 2;
  const xs = Array.from({ length: n }, (_, i) => i - (n - 1) / 2);
  const panes: CottagePane[] = [];
  const pane = (x: number, z: number, rotY: number): void => {
    const g = cfg.glow, nx = Math.sin((rotY * Math.PI) / 180), nz = Math.cos((rotY * Math.PI) / 180);
    panes.push({ x: x * u + nx * g.out, y: g.y, z: z * u + nz * g.out, rotY });
  };
  xs.forEach((x, i) => {
    bake(PIECES[c.front[i]!]!, x, 0, 0.35, 0, wallTint);
    bake(PIECES[c.back[i]!]!, x, 0, -0.35, 180, wallTint);
    if (c.front[i]!.startsWith('window')) pane(x, 0.35, 0);
    bake(ROOF[c.roof], x, 1, 0, 270, roofTint);
  });
  const side = half - 0.15;
  bake(PIECES[c.left]!, -side, 0, 0, 270, wallTint);
  bake(PIECES[c.right]!, side, 0, 0, 90, wallTint);
  if (c.left.startsWith('window')) pane(-side, 0, 270);
  if (c.right.startsWith('window')) pane(side, 0, 90);
  bake(GABLE, -side, 1, 0, 270, wallTint);
  bake(GABLE, side, 1, 0, 90, wallTint);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bake(CORNER, sx * (half - 0.17), 0, sz * 0.33, 0, wallTint);

  const doorAt = xs[c.front.indexOf('door')] ?? xs[c.front.indexOf('wreath_wall')];
  if (c.wreath && doorAt !== undefined) bake(WREATH, doorAt, 0.8, 0.6, 0, white, 0.8);
  if (c.porch) xs.forEach((x, i) => c.front[i] !== 'door' && bake(FENCE, x, 0, 0.6, 0, white, 0.9));

  if (geos.length === 0 || !material) throw new Error(`Cottage "${c.id}": kit pieces missing from the asset registry`);
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error(`Cottage "${c.id}": kit pieces have incompatible attributes`);
  geos.forEach((g) => g.dispose());
  const mat = (material as THREE.Material).clone() as THREE.MeshStandardMaterial;
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'cottage-merged';
  root.add(mesh);
  merged.computeBoundingBox();

  if (c.lantern && doorAt !== undefined) {
    const l = assets.create(LANTERN);
    l.root.position.set((doorAt + 0.68) * u, 0, 0.78 * u);
    root.add(l.root);
  }

  const bulbs: CottageBulb[] = [];
  if (c.lights && c.lights.length > 0) {
    const count = n * 5 + 1, from = -(half - 0.1), to = half - 0.1;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      bulbs.push({ x: (from + (to - from) * t) * u, y: (0.98 - Math.sin(t * Math.PI) * 0.08) * u, z: 0.72 * u, color: c.lights[i % c.lights.length]! });
    }
  }
  return { root, panes, bulbs, top: merged.boundingBox!.max.y };
}
