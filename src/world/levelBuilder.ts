import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../core/assets/registry';
import type { Level } from './levelLoader';
import { COTTAGES } from './cottages';
import { buildCottage, type BuiltCottage } from '../render/cottage';
import { buildCottageDecor } from '../render/cottageDecor';
import { windowGlowMaterial } from '../render/windowGlow';
import { tickSway } from '../render/sway';

export interface BuiltLevel {
  root: THREE.Group;
  /** Animated/skinned instances that need update(dt) each frame. */
  animated: ModelInstance[];
  /** Procedural roots with userData.update. */
  updaters: THREE.Object3D[];
  houses: Map<string, { root: THREE.Object3D; chimney: THREE.Object3D | null; top: number }>;
  stats: { instancedMeshes: number; instances: number; objects: number };
}

/** Deterministic pseudo-random in [0,1) from integer coords (stable jitter between reloads). */
export function hash2(x: number, z: number, salt = 0): number {
  let h = Math.imul(x * 374761393 + z * 668265263 + salt * 2147483647, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function canInstance(inst: ModelInstance): boolean {
  if (inst.mixer) return false;
  let ok = true;
  inst.root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh || o.userData.update || o instanceof THREE.Sprite || o instanceof THREE.Points) ok = false;
  });
  return ok;
}

/** Turn a model into InstancedMeshes, one per sub-mesh, placed at each transform. */
export function instanceModel(proto: ModelInstance, transforms: THREE.Matrix4[], out: THREE.Group): number {
  proto.root.updateMatrixWorld(true);
  let n = 0;
  proto.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, transforms.length);
    im.castShadow = mesh.castShadow;
    im.receiveShadow = true;
    im.name = `inst:${proto.id}:${mesh.name}`;
    transforms.forEach((t, i) => im.setMatrixAt(i, _m.multiplyMatrices(t, mesh.matrixWorld)));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    out.add(im);
    n++;
  });
  return n;
}

const windowGeo = new THREE.BoxGeometry(0.5, 0.55, 0.06);

/** Two warm emissive panes on the house's camera-facing side (pack atlases can't glow by material). */
function addWindowGlow(house: THREE.Object3D, box: THREE.Box3, color: string, intensity: number): void {
  const m = windowGlowMaterial(color, intensity);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const facesPlusZ = Math.cos(house.rotation.y) > 0;
  const z = facesPlusZ ? box.max.z + 0.03 : box.min.z - 0.03;
  for (const sx of [-0.25, 0.25]) {
    const w = new THREE.Mesh(windowGeo, m);
    w.position.set(c.x + sx * size.x, box.min.y + size.y * 0.32, z);
    w.name = 'window-glow';
    house.parent?.add(w);
  }
}

export function buildLevel(level: Level, assets: AssetRegistry): BuiltLevel {
  const root = new THREE.Group();
  root.name = `level:${level.id}`;
  const animated: ModelInstance[] = [];
  const updaters: THREE.Object3D[] = [];
  const stats = { instancedMeshes: 0, instances: 0, objects: 0 };
  const wind = new THREE.Object3D();
  wind.userData.update = (_dt: number, t: number) => tickSway(t);
  updaters.push(wind);
  const { grid } = level;

  // Floors: one InstancedMesh of thin tiles per floor type.
  const floorTiles = new Map<string, [number, number][]>();
  for (let z = 0; z < grid.h; z++)
    for (let x = 0; x < grid.w; x++) {
      const f = grid.floorAt(x, z);
      if (!floorTiles.has(f)) floorTiles.set(f, []);
      floorTiles.get(f)!.push([x, z]);
    }
  const tileGeo = new THREE.BoxGeometry(1, 0.2, 1);
  for (const [f, list] of floorTiles) {
    const def = level.floors[f];
    if (!def) continue;
    const im = new THREE.InstancedMesh(tileGeo, new THREE.MeshLambertMaterial({ color: def.color, flatShading: true }), list.length);
    im.receiveShadow = true;
    im.name = `floor:${f}`;
    list.forEach(([x, z], i) => im.setMatrixAt(i, _m.makeTranslation(x + 0.5, def.y - 0.1, z + 0.5)));
    im.instanceMatrix.needsUpdate = true;
    root.add(im);
    stats.instancedMeshes++;
    stats.instances += list.length;
  }

  // Legend models: instanced when static, cloned otherwise.
  const byModel = new Map<string, { tiles: [number, number][]; rotY: number; jitter: boolean }>();
  level.tiles.forEach((row, z) => {
    for (let x = 0; x < row.length; x++) {
      const e = level.legend[row[x]!];
      if (!e?.model) continue;
      const k = `${e.model}|${e.rotY}|${e.jitter}`;
      if (!byModel.has(k)) byModel.set(k, { tiles: [], rotY: e.rotY, jitter: e.jitter });
      byModel.get(k)!.tiles.push([x, z]);
    }
  });
  for (const [k, g] of byModel) {
    const id = k.split('|')[0]!;
    const transforms = g.tiles.map(([x, z]) => {
      const yaw = THREE.MathUtils.degToRad(g.rotY) + (g.jitter ? hash2(x, z) * Math.PI * 2 : 0);
      const sc = g.jitter ? 0.85 + hash2(x, z, 7) * 0.3 : 1;
      return new THREE.Matrix4().compose(_p.set(x + 0.5, 0, z + 0.5), _q.setFromAxisAngle(_up, yaw), _s.setScalar(sc));
    });
    const proto = assets.createScenery(id);
    if (canInstance(proto)) {
      stats.instancedMeshes += instanceModel(proto, transforms, root);
      stats.instances += transforms.length;
    } else {
      transforms.forEach((t, i) => {
        const inst = i === 0 ? proto : assets.createScenery(id);
        t.decompose(inst.root.position, inst.root.quaternion, inst.root.scale);
        root.add(inst.root);
        if (inst.mixer) animated.push(inst);
        if (inst.root.children[0]?.userData.update) updaters.push(inst.root.children[0]);
        stats.objects++;
      });
    }
  }

  // Houses + chimneys.
  const houses: BuiltLevel['houses'] = new Map();
  const cottages: { built: BuiltCottage; world: THREE.Matrix4 }[] = [];
  for (const h of level.houses) {
    const variant = h.cottage ? COTTAGES.variants[h.cottage] : undefined;
    if (h.cottage && !variant) throw new Error(`House ${h.id}: unknown cottage "${h.cottage}"`);
    const cot = variant ? buildCottage(assets, COTTAGES, variant) : null;
    const inst = cot ? { root: cot.root, mixer: null } : assets.createScenery(h.model);
    inst.root.position.set(h.tile[0] + h.size[0] / 2, 0, h.tile[1] + h.size[1] / 2);
    inst.root.rotation.y = THREE.MathUtils.degToRad(h.rotY);
    root.add(inst.root);
    stats.objects++;
    const box = new THREE.Box3().setFromObject(inst.root);
    const top = cot ? cot.top : Number.isFinite(box.max.y) ? box.max.y : 2;
    if (cot) {
      inst.root.updateMatrixWorld(true);
      cottages.push({ built: cot, world: inst.root.matrixWorld.clone() });
    }
    let chimney: THREE.Object3D | null = null;
    if (h.target) {
      const cid = level.chimneyModels?.[h.lock] ?? (h.lock === 'none' ? 'chimney_brick' : 'chimney_brick_locked');
      const c = assets.create(cid);
      c.root.position.set(h.tile[0] + h.chimney[0] + 0.5, top - 0.7, h.tile[1] + h.chimney[1] + 0.5);
      root.add(c.root);
      chimney = c.root;
      stats.objects++;
    }
    if (h.windows && !cot) addWindowGlow(inst.root, box, level.windowColor, level.windowIntensity);
    houses.set(h.id, { root: inst.root, chimney, top });
  }

  for (const o of buildCottageDecor(cottages, level.windowColor, level.windowIntensity, COTTAGES.glow.size)) {
    root.add(o);
    if (o.userData.update) updaters.push(o);
    stats.instancedMeshes++;
  }

  // Free props: repeated static models become InstancedMeshes (one draw call per sub-mesh); the rest are cloned.
  const propGroups = new Map<string, typeof level.props>();
  for (const p of level.props) propGroups.set(p.model, [...(propGroups.get(p.model) ?? []), p]);
  for (const [id, list] of propGroups) {
    const proto = assets.createScenery(id);
    if (list.length > 1 && canInstance(proto)) {
      const ts = list.map((p) => new THREE.Matrix4().compose(_p.set(p.tile[0] + p.size[0] / 2, 0, p.tile[1] + p.size[1] / 2), _q.setFromAxisAngle(_up, THREE.MathUtils.degToRad(p.rotY)), _s.setScalar(p.scale)));
      // The registry's own scale lives inside the model, so instancing keeps it.
      stats.instancedMeshes += instanceModel(proto, ts, root);
      stats.instances += ts.length;
      continue;
    }
    list.forEach((p, i) => {
      const inst = i === 0 ? proto : assets.createScenery(id);
      inst.root.position.set(p.tile[0] + p.size[0] / 2, 0, p.tile[1] + p.size[1] / 2);
      inst.root.rotation.y = THREE.MathUtils.degToRad(p.rotY);
      inst.root.scale.multiplyScalar(p.scale);
      root.add(inst.root);
      if (inst.mixer) animated.push(inst);
      if (inst.root.children[0]?.userData.update) updaters.push(inst.root.children[0]);
      stats.objects++;
    });
  }

  return { root, animated, updaters, houses, stats };
}
