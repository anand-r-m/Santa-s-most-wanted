import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GameContext, Scene } from './Scene';
import type { ModelInstance } from '../core/assets/registry';
import { ANIM_NAMES, type AnimName } from '../core/assets/types';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { disposeObject } from '../render/renderer';
import { layoutGallery, roleRow, sectionOf, type LayoutItem, type Placed } from './gallery/layout';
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
  /** 'role' labels show just the id; 'base' entries are hidden until the panel toggle is on. */
  kind: 'role' | 'base' | 'other';
}

const ANIM_CYCLE_S = 2.5;
/** Game roles in display order (the 10 cast roles); any other character-section id follows. */
const ROLE_ORDER = ['santa', 'tax_agent', 'elite_agent', 'youtuber_kid', 'camera_dad', 'aunty', 'parent', 'kid_sleeping', 'grandpa', 'elf'];
const ROLE_PITCH = 3.2;
const ROLE_CENTER = { x: 16, z: 0 };
const PANEL_PX = 360;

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
  private showBase = false;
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

    const roleIds = items.filter((i) => i.section === 'character').map((i) => i.id);
    roleIds.sort((a, b) => (ROLE_ORDER.indexOf(a) + 1 || 99) - (ROLE_ORDER.indexOf(b) + 1 || 99));
    const yawRad = THREE.MathUtils.degToRad(ctx.config.camera.yawDeg);
    const roles: Placed[] = roleRow(roleIds.length, ROLE_PITCH, yawRad, ROLE_CENTER.x, ROLE_CENTER.z).map((p, i) => ({ ...p, id: roleIds[i]! }));
    const rest = layoutGallery(items.filter((i) => i.section !== 'character'), 34, 1.2, 3, 16);
    const { headers, depth } = rest;
    const placed = [...roles, ...rest.placed];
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
      const kind = roleIds.includes(p.id) ? 'role' : ctx.assets.def(p.id)?.tags.includes('base') ? 'base' : 'other';
      if (kind === 'role') label.classList.add('gallery-role');
      if (kind === 'base') b.obj.visible = false;
      this.entries.push({ id: p.id, inst: b.inst, obj: b.obj, label, anchor: new THREE.Vector3(p.x, b.size.y + 0.3, p.z), anims, animIdx: 0, kind });
    }
    for (const h of headers) {
      const el = document.createElement('div');
      el.className = 'gallery-label gallery-header';
      el.textContent = h.section.toUpperCase();
      this.labelLayer.appendChild(el);
      this.entries.push({ id: `#${h.section}`, inst: null, obj: new THREE.Object3D(), label: el, anchor: new THREE.Vector3(h.x - 1, 0, h.z + 0.5), anims: [], animIdx: 0, kind: h.section === 'base' ? 'base' : 'other' });
    }

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, depth + 20).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#E8F0FF' }));
    ground.scale.set(1, 1, (depth + 40) / (depth + 20));
    ground.position.set(17, -0.01, (depth - 14) / 2);
    ground.receiveShadow = true;
    this.three.add(ground);

    const c = ctx.config.camera;
    const pitch = THREE.MathUtils.degToRad(c.pitchDeg);
    const yaw = THREE.MathUtils.degToRad(c.yawDeg);
    const target = new THREE.Vector3(ROLE_CENTER.x, 0, ROLE_CENTER.z);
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
    let fitted = false;
    this.offResize = ctx.view.onResize((w, h) => {
      const vh = 14;
      Object.assign(this.camera, { left: (-vh * w) / h / 2, right: (vh * w) / h / 2, top: vh / 2, bottom: -vh / 2, near: 0.1, far: 400 });
      if (!fitted) {
        // First frame: fit the role row into the part of the screen not covered by the side panel.
        fitted = true;
        const usable = w > 800 ? w - PANEL_PX : w;
        const rowLen = (roleIds.length - 1) * ROLE_PITCH + 5;
        this.camera.zoom = Math.min(1.3, ((vh * usable) / h) / rowLen);
        const shiftM = ((w - usable) / 2) * (vh / (this.camera.zoom * h));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(shiftM);
        this.controls.target.add(right);
        this.camera.position.add(right);
        this.controls.update();
      }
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
      baseCount: this.entries.filter((e) => e.kind === 'base' && !e.id.startsWith('#')).length,
      onBase: (on) => {
        this.showBase = on;
        for (const e of this.entries) if (e.kind === 'base' && !e.id.startsWith('#')) e.obj.visible = on;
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
      if (e.kind === 'base' && !this.showBase) continue;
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
      const hiddenBase = e.kind === 'base' && !this.showBase;
      const visible = !hiddenBase && this.tmp.x > -1.1 && this.tmp.x < 1.1 && this.tmp.y > -1.1 && this.tmp.y < 1.1;
      e.label.style.display = visible ? '' : 'none';
      if (!visible) continue;
      const x = ((this.tmp.x + 1) / 2) * w;
      const y = ((1 - this.tmp.y) / 2) * h;
      const anim = e.anims.length && e.kind !== 'role' ? ` · ${e.anims[e.animIdx]}` : '';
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
