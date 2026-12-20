import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GameContext, Scene } from './Scene';
import type { ModelInstance } from '../core/assets/registry';
import { ANIM_NAMES, type AnimName } from '../core/assets/types';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { disposeObject } from '../render/renderer';
import { layoutGallery, sectionOf, type LayoutItem } from './gallery/layout';
import { GalleryPanel } from './gallery/panel';
import lightingJson from '../data/lighting.json';

interface Entry {
  id: string;
  inst: ModelInstance | null;
  obj: THREE.Object3D;
  label: HTMLDivElement;
  anchor: THREE.Vector3;
  anims: AnimName[];
  animIdx: number;
}

const ANIM_CYCLE_S = 2.5;

/** ?gallery=1 — every registered asset in a labelled grid under the R1 night lighting. */
export class GalleryScene implements Scene {
  readonly id = 'gallery' as const;
  readonly three = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera();
  private ctx!: GameContext;
  private controls!: OrbitControls;
  private rig!: LightRig;
  private entries: Entry[] = [];
  private labelLayer!: HTMLDivElement;
  private panel!: GalleryPanel;
  private offResize: (() => void) | null = null;
  private animTimer = 0;
  private showLabels = true;
  private tmp = new THREE.Vector3();

  async enter(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    await ctx.assets.preload();
    const preset = parseLighting(lightingJson).r1_night!;
    const camDist = ctx.config.camera.distance;
    this.rig = applyLighting(this.three, preset, { camDistance: camDist, shadows: !ctx.mobile, shadowMapSize: ctx.config.render.shadowMapSize, shadowExtent: 40 });

    const items: LayoutItem[] = [];
    const built = new Map<string, { inst: ModelInstance | null; obj: THREE.Object3D; size: THREE.Vector3 }>();
    for (const id of ctx.assets.ids()) {
      const inst = ctx.assets.create(id);
      const size = new THREE.Box3().setFromObject(inst.root).getSize(new THREE.Vector3());
      if (!Number.isFinite(size.x)) size.set(1, 1, 1);
      built.set(id, { inst, obj: inst.root, size });
      items.push({ id, section: sectionOf(ctx.assets.def(id)?.tags ?? []), w: size.x, d: size.z });
    }
    for (const [id, v] of Object.entries(ctx.assets.data.vfx)) {
      const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/${v.src}`);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.position.y = 0.6;
      const g = new THREE.Group();
      g.add(sp);
      const key = `vfx:${id}`;
      built.set(key, { inst: null, obj: g, size: new THREE.Vector3(1, 1.2, 1) });
      items.push({ id: key, section: 'vfx', w: 1, d: 1 });
    }

    const { placed, headers, depth } = layoutGallery(items, 34);
    this.labelLayer = ctx.ui.layer('gallery-labels');
    for (const p of placed) {
      const b = built.get(p.id)!;
      b.obj.position.set(p.x, 0, p.z);
      this.three.add(b.obj);
      const anims = b.inst ? ANIM_NAMES.filter((a) => b.inst!.has(a)) : [];
      if (b.inst && anims.length) b.inst.play(anims[0]!);
      const res = p.id.startsWith('vfx:') ? 'vfx' : ctx.assets.resolve(p.id);
      const label = document.createElement('div');
      label.className = `gallery-label res-${res}`;
      label.textContent = p.id;
      this.labelLayer.appendChild(label);
      this.entries.push({ id: p.id, inst: b.inst, obj: b.obj, label, anchor: new THREE.Vector3(p.x, b.size.y + 0.25, p.z), anims, animIdx: 0 });
    }
    for (const h of headers) {
      const el = document.createElement('div');
      el.className = 'gallery-label gallery-header';
      el.textContent = h.section.toUpperCase();
      this.labelLayer.appendChild(el);
      this.entries.push({ id: `#${h.section}`, inst: null, obj: new THREE.Object3D(), label: el, anchor: new THREE.Vector3(h.x - 1, 0, h.z + 0.5), anims: [], animIdx: 0 });
    }

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, depth + 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#E8F0FF' }));
    ground.position.set(17, -0.01, depth / 2);
    ground.receiveShadow = true;
    this.three.add(ground);

    const c = ctx.config.camera;
    const pitch = THREE.MathUtils.degToRad(c.pitchDeg);
    const yaw = THREE.MathUtils.degToRad(c.yawDeg);
    const target = new THREE.Vector3(8, 0, 4);
    this.camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * camDist,
      target.y + Math.sin(pitch) * camDist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * camDist,
    );
    this.controls = new OrbitControls(this.camera, ctx.view.canvas);
    this.controls.target.copy(target);
    this.controls.enableDamping = true;
    this.controls.screenSpacePanning = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minZoom = 0.25;
    this.controls.maxZoom = 6;
    this.controls.update();
    this.offResize = ctx.view.onResize((w, h) => {
      const vh = 14;
      Object.assign(this.camera, { left: (-vh * w) / h / 2, right: (vh * w) / h / 2, top: vh / 2, bottom: -vh / 2, near: 0.1, far: 400 });
      this.camera.updateProjectionMatrix();
    });

    const fallbacks = ctx.assets.ids().filter((id) => ctx.assets.resolve(id) === 'fallback');
    this.panel = new GalleryPanel(ctx, {
      total: ctx.assets.ids().length,
      vfx: Object.keys(ctx.assets.data.vfx).length,
      fallbacks,
      warnings: ctx.assets.warnings,
      onLabels: (on) => {
        this.showLabels = on;
        this.labelLayer.style.display = on ? '' : 'none';
      },
      onFog: (on) => {
        this.three.fog = on && preset.fog ? new THREE.Fog(preset.fog.color, camDist + preset.fog.near, camDist + preset.fog.far) : null;
      },
    });
  }

  update(dt: number, t: number): void {
    this.controls.update();
    this.rig.follow(this.controls.target);
    this.animTimer += dt;
    const cycle = this.animTimer >= ANIM_CYCLE_S;
    if (cycle) this.animTimer = 0;
    for (const e of this.entries) {
      if (e.inst) {
        if (cycle && e.anims.length > 1) {
          e.animIdx = (e.animIdx + 1) % e.anims.length;
          e.inst.play(e.anims[e.animIdx]!);
        }
        e.inst.update(dt);
      }
      const upd = (e.obj.children[0]?.userData.update ?? e.obj.userData.update) as ((dt: number, t: number) => void) | undefined;
      upd?.(dt, t);
    }
    if (this.showLabels) this.placeLabels();
  }

  private placeLabels(): void {
    const w = this.ctx.view.width;
    const h = this.ctx.view.height;
    for (const e of this.entries) {
      this.tmp.copy(e.anchor).project(this.camera);
      const visible = this.tmp.x > -1.1 && this.tmp.x < 1.1 && this.tmp.y > -1.1 && this.tmp.y < 1.1;
      e.label.style.display = visible ? '' : 'none';
      if (!visible) continue;
      const x = ((this.tmp.x + 1) / 2) * w;
      const y = ((1 - this.tmp.y) / 2) * h;
      const anim = e.anims.length ? ` · ${e.anims[e.animIdx]}` : '';
      const text = e.id + anim;
      if (e.label.textContent !== text && !e.id.startsWith('#')) e.label.textContent = text;
      e.label.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
    }
  }

  exit(): void {
    this.offResize?.();
    this.controls.dispose();
    this.panel.dispose();
    this.labelLayer.remove();
    disposeObject(this.three);
    this.three.clear();
  }
}
