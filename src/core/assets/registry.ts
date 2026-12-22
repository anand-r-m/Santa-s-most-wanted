import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makePlaceholder } from './placeholder';
import { applyMaterialStyle } from './tint';
import { addOutline } from '../../render/outline';
import { mergeStatic } from '../../render/mergeStatic';
import type { AnimName, AssetsData, AttachDef, ModelDef, Resolution } from './types';

export type Factory = (params: Record<string, unknown>) => THREE.Object3D;
export type FactoryMap = Record<string, Factory>;
export type GltfLoadFn = (url: string) => Promise<GLTF>;

/** A spawned model. `play` is a no-op for static models. */
export class ModelInstance {
  mixer: THREE.AnimationMixer | null = null;
  current: AnimName | null = null;
  private actions = new Map<AnimName, THREE.AnimationAction>();

  constructor(
    readonly id: string,
    readonly root: THREE.Object3D,
    clips: THREE.AnimationClip[],
    anims: ModelDef['anims'],
  ) {
    if (clips.length === 0) return;
    this.mixer = new THREE.AnimationMixer(root);
    for (const [name, clipName] of Object.entries(anims) as [AnimName, string][]) {
      const clip = clips.find((c) => c.name === clipName);
      if (clip) this.actions.set(name, this.mixer.clipAction(clip));
    }
  }

  has(name: AnimName): boolean {
    return this.actions.has(name);
  }

  play(name: AnimName, fade = 0.15, once = false): void {
    if (this.current === name) return;
    const next = this.actions.get(name) ?? this.actions.get('idle');
    if (!next) return;
    const prev = this.current ? this.actions.get(this.current) : undefined;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
    this.current = name;
  }

  /** Run several clips at once with the given weights (e.g. idle/walk/run by speed). Missing clips are skipped. */
  blend(weights: Partial<Record<AnimName, number>>): void {
    this.current = null;
    for (const [name, w] of Object.entries(weights) as [AnimName, number][]) {
      const a = this.actions.get(name);
      if (!a) continue;
      if (!a.isRunning()) {
        a.reset();
        a.play();
      }
      a.setEffectiveWeight(w);
    }
  }

  update(dt: number): void {
    this.mixer?.update(dt);
  }
}

/** id → model. Never throws on missing art: falls back to a coloured primitive. */
export class AssetRegistry {
  private gltfs = new Map<string, GLTF>();
  private centers = new Map<string, THREE.Vector3>();
  private failed = new Set<string>();
  readonly warnings: string[] = [];
  /** Global multiplier for models tagged `character` (settings.json world.characterScale). */
  characterScale = 1;

  constructor(
    readonly data: AssetsData,
    private factories: FactoryMap,
    private loadGltf: GltfLoadFn | null,
    private baseUrl = '',
  ) {}

  ids(tag?: string): string[] {
    return Object.keys(this.data.models).filter((id) => !tag || this.data.models[id]!.tags.includes(tag));
  }

  def(id: string): ModelDef | undefined {
    return this.data.models[id];
  }

  /** How `create(id)` will build this id (given what has loaded so far). Pure. */
  resolve(id: string): Resolution {
    const d = this.data.models[id];
    if (!d) return 'missing';
    if (d.src && this.gltfs.has(d.src)) return 'glb';
    // Not loaded yet but loadable: preload() will make it a GLB.
    if (d.src && this.loadGltf && !this.failed.has(d.src)) return 'glb';
    if (d.factory && this.factories[d.factory]) return 'factory';
    return 'fallback';
  }

  /** `create`, folded into as few meshes as possible when it is a procedural model without moving parts (scenery nobody looks inside). */
  createScenery(id: string): ModelInstance {
    const inst = this.create(id);
    let still = this.resolve(id) === 'factory';
    if (still) inst.root.traverse((o) => { if (o.userData.update) still = false; });
    if (still) mergeStatic(inst.root);
    return inst;
  }

  /** Load the GLBs for these ids (default: all). Failures are recorded, not thrown. */
  async preload(ids: string[] = this.ids()): Promise<void> {
    if (!this.loadGltf) return;
    const srcs = new Set<string>();
    for (const id of ids) {
      const s = this.data.models[id]?.src;
      if (s && !this.gltfs.has(s) && !this.failed.has(s)) srcs.add(s);
    }
    await Promise.all(
      [...srcs].map(async (s) => {
        try {
          this.gltfs.set(s, await this.loadGltf!(this.baseUrl + s));
        } catch (e) {
          this.failed.add(s);
          this.warnings.push(`GLB failed: ${s} (${String(e)})`);
        }
      }),
    );
  }

  /** Dark inverted-hull outline on character models (render/outline.ts). Set before scenes spawn characters. */
  outline = false;

  create(id: string): ModelInstance {
    const d = this.data.models[id];
    if (!d) {
      this.warnings.push(`Unknown asset id: ${id}`);
      return new ModelInstance(id, makePlaceholder(id), [], {});
    }
    let inner: THREE.Object3D;
    let clips: THREE.AnimationClip[] = [];
    const gltf = d.src ? this.gltfs.get(d.src) : undefined;
    if (gltf) {
      inner = SkeletonUtils.clone(gltf.scene);
      clips = gltf.animations;
      applyMaterialStyle(id, inner, d);
      if (d.center) {
        let c = this.centers.get(id);
        if (!c) {
          const b = new THREE.Box3().setFromObject(inner);
          c = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
          if (!Number.isFinite(c.x)) c.set(0, 0, 0);
          this.centers.set(id, c);
        }
        const wrap = new THREE.Group();
        inner.position.sub(c);
        wrap.add(inner);
        inner = wrap;
      }
      for (const name of d.hide) {
        const n = inner.getObjectByName(name);
        if (n) n.visible = false;
      }
    } else if (d.factory && this.factories[d.factory]) {
      inner = this.factories[d.factory]!(d.params);
    } else {
      inner = makePlaceholder(id, d.fallback);
    }
    inner.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    if (gltf && this.outline && d.tags.includes('character')) addOutline(inner);
    for (const a of d.attach) this.attach(inner, a);
    const sc = d.scale * (d.tags.includes('character') ? this.characterScale : 1);
    inner.scale.set(sc * d.girth, sc, sc * d.girth);
    inner.rotation.y = THREE.MathUtils.degToRad(d.rotY);
    inner.position.y = d.yOffset;
    const root = new THREE.Group();
    root.name = id;
    root.add(inner);
    return new ModelInstance(id, root, clips, d.anims);
  }

  private attach(model: THREE.Object3D, a: AttachDef): void {
    const f = this.factories[a.factory];
    if (!f) {
      this.warnings.push(`Unknown accessory factory: ${a.factory}`);
      return;
    }
    const acc = f(a.params ?? {});
    mergeStatic(acc);
    const parent = (a.bone && model.getObjectByName(a.bone)) || model;
    if (a.pos) acc.position.set(...a.pos);
    if (a.rot) acc.rotation.set(...a.rot.map((r) => THREE.MathUtils.degToRad(r)) as [number, number, number]);
    if (a.scale) acc.scale.setScalar(a.scale);
    parent.add(acc);
  }
}
