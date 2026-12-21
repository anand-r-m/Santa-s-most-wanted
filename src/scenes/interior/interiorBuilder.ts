/**
 * Builds the dollhouse interior from a RoomPlan: instanced floor tiles, walls cut by kind (back walls
 * full height, camera-facing and inner walls low with a light cap so the cut reads), fixtures
 * (fireplace, tree, bed), seeded furniture and toys, the warm point lights and the moonlit windows.
 */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { RoomPlan } from '../../world/roomPlan';
import { footprintCentre, wallKind, type Fixture, type WallKind } from '../../world/roomTemplate';
import type { InteriorConfig, PointLightDef } from '../../systems/interiorConfig';
import { buildMoonlight } from './interiorMoonlight';
import { WallFade, fadeable, type WallTile } from './interiorWallFade';

export interface FlickerLight {
  light: THREE.PointLight;
  base: number;
  flicker: number;
  phase: number;
}

export interface BuiltInterior {
  root: THREE.Group;
  animated: ModelInstance[];
  updaters: THREE.Object3D[];
  lights: FlickerLight[];
  /** Faint neutral-warm light that follows Santa so he reads against the dark room. */
  santaLight: THREE.PointLight;
  /** Fades camera-facing wall sections that hide Santa. */
  wallFades: WallFade[];
  toys: Map<string, THREE.Object3D>;
  cookies: THREE.Object3D | null;
  /** World centres. */
  fire: { x: number; z: number };
  tree: { x: number; z: number };
  drop: { x: number; z: number };
  bed: { x: number; z: number; rotY: number };
  dispose(): void;
}

const DEG = Math.PI / 180;

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], name: string): THREE.InstancedMesh | null {
  if (mats.length === 0) return null;
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  im.receiveShadow = true;
  im.name = name;
  return im;
}

function pointLight(d: PointLightDef, x: number, z: number, exposure: number): FlickerLight {
  const light = new THREE.PointLight(d.color, d.intensity * exposure, d.distance, d.decay);
  light.position.set(x, d.height, z);
  return { light, base: d.intensity * exposure, flicker: d.flicker, phase: Math.random() * 10 };
}

export function buildInterior(plan: RoomPlan, cfg: InteriorConfig, assets: AssetRegistry, exposure: number, moonDir: readonly [number, number, number], camAngles: { yawDeg: number; pitchDeg: number }): BuiltInterior {
  const t = plan.template;
  const root = new THREE.Group();
  root.name = `interior:${t.id}`;
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => (owned.push(x), x);

  // Floors: one instanced 1×1 slab per floor kind.
  const slab = own(new THREE.BoxGeometry(1, 0.1, 1));
  const byFloor = new Map<string, THREE.Matrix4[]>();
  const walls: Record<WallKind, THREE.Matrix4[]> = { back: [], front: [], inner: [] };
  const fadeTiles: Record<'front' | 'inner', WallTile[]> = { front: [], inner: [] };
  t.tiles.forEach((row, z) => {
    for (let x = 0; x < t.w; x++) {
      const e = t.legend[row[x]!]!;
      if (e.wall) {
        const kind = wallKind(t, x, z);
        walls[kind].push(new THREE.Matrix4().makeTranslation(x + 0.5, 0, z + 0.5));
        if (kind !== 'back') fadeTiles[kind].push({ x, z, height: kind === 'front' ? cfg.walls.frontHeight : cfg.walls.innerHeight });
        continue;
      }
      const list = byFloor.get(e.floor) ?? [];
      list.push(new THREE.Matrix4().makeTranslation(x + 0.5, -0.05, z + 0.5));
      byFloor.set(e.floor, list);
    }
  });
  for (const [floor, mats] of byFloor) {
    const im = instanced(slab, own(new THREE.MeshLambertMaterial({ color: t.floors[floor], flatShading: true })), mats, `floor:${floor}`);
    if (im) root.add(im);
  }
  const wc = cfg.walls;
  const wallMat = own(new THREE.MeshLambertMaterial({ color: wc.color, flatShading: true }));
  const capMat = own(new THREE.MeshLambertMaterial({ color: wc.capColor, flatShading: true }));
  const skirtMat = own(new THREE.MeshLambertMaterial({ color: wc.skirtColor, flatShading: true }));
  const heights: Record<WallKind, number> = { back: wc.backHeight, front: wc.frontHeight, inner: wc.innerHeight };
  const wallFades: WallFade[] = [];
  for (const kind of ['back', 'front', 'inner'] as const) {
    const hgt = heights[kind];
    // Camera-facing + inner walls fade per instance (aFade) when they hide Santa; back walls never do.
    const fade = kind === 'back' ? null : new WallFade(fadeTiles[kind], wc.fade, camAngles.yawDeg, camAngles.pitchDeg);
    if (fade) wallFades.push(fade);
    const mats = fade ? [own(fadeable(wallMat)), own(fadeable(capMat)), own(fadeable(skirtMat))] : [wallMat, capMat, skirtMat];
    const withFade = (g: THREE.BufferGeometry) => (fade && g.setAttribute('aFade', fade.attr), g);
    const geo = own(withFade(new THREE.BoxGeometry(1, hgt, 1).translate(0, hgt / 2, 0)));
    const im = instanced(geo, mats[0]!, walls[kind], `walls:${kind}`);
    if (!im) continue;
    root.add(im);
    if (kind !== 'back') {
      const cap = own(withFade(new THREE.BoxGeometry(1.02, 0.06, 1.02).translate(0, hgt, 0)));
      root.add(instanced(cap, mats[1]!, walls[kind], `caps:${kind}`)!);
    }
    const skirt = own(withFade(new THREE.BoxGeometry(1.04, Math.min(0.16, hgt * 0.5), 1.04).translate(0, 0.08, 0)));
    root.add(instanced(skirt, mats[2]!, walls[kind], `skirt:${kind}`)!);
  }

  const animated: ModelInstance[] = [];
  const updaters: THREE.Object3D[] = [];
  const place = (model: string, x: number, z: number, rotY: number, scale: number, y = 0): THREE.Object3D => {
    const inst = assets.create(model);
    inst.root.position.set(x, y, z);
    inst.root.rotation.y = rotY;
    if (scale !== 1) inst.root.scale.multiplyScalar(scale);
    root.add(inst.root);
    if (inst.mixer) animated.push(inst);
    inst.root.traverse((o) => {
      if (o.userData.update) updaters.push(o);
    });
    return inst.root;
  };
  const fixture = (f: Fixture) => {
    const c = footprintCentre(f);
    place(f.model, c.x, c.z, f.rotY * DEG, f.scale);
    return c;
  };
  const fire = fixture(t.fireplace);
  const tree = fixture(t.tree);
  const bedC = fixture(t.bed);
  for (const f of plan.furniture) place(f.model, f.x, f.z, f.rotY, f.scale);
  const toys = new Map<string, THREE.Object3D>();
  for (const toy of plan.toys) toys.set(toy.id, place(toy.model, toy.x, toy.z, toy.rotY, 1));
  const cookies = plan.cookies ? place(t.plumCake ? 'plum_cake' : 'milk_cookies', plan.cookies.x, plan.cookies.z, 0, 1, plan.cookies.y) : null;

  // Lights: the fireplace glow (flickers) and one per lamp slot.
  const lights: FlickerLight[] = [pointLight(cfg.lights.fire, fire.x, fire.z + 0.9, exposure)];
  for (const f of plan.furniture) if (f.light) lights.push(pointLight(cfg.lights.lamp, f.x, f.z, exposure));
  for (const l of lights) root.add(l.light);
  const sd = cfg.lights.santa;
  const santaLight = new THREE.PointLight(sd.color, sd.intensity * exposure, sd.distance, sd.decay);
  santaLight.position.set(0, sd.height, 0);
  root.add(santaLight);
  buildMoonlight(root, t.windows, cfg.moonlight, moonDir, own);

  const drop = { x: t.tree.drop[0] + 0.5, z: t.tree.drop[1] + 0.5 };
  return {
    root, animated, updaters, lights, santaLight, wallFades, toys, cookies,
    fire, tree, drop,
    bed: { ...bedC, rotY: t.bed.rotY * DEG },
    dispose() {
      for (const o of owned) o.dispose();
      root.removeFromParent();
    },
  };
}

/** Fireplace flicker (±flicker around the base intensity, two sines so it doesn't pulse evenly). */
export function updateLights(lights: FlickerLight[], t: number): void {
  for (const l of lights) {
    if (l.flicker <= 0) continue;
    const n = Math.sin(t * 11 + l.phase) * 0.6 + Math.sin(t * 4.3 + l.phase * 2) * 0.4;
    l.light.intensity = l.base * (1 + n * l.flicker);
  }
}
