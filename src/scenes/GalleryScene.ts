import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import type { ModelInstance } from '../core/assets/registry';
import { ANIM_NAMES, type AnimName } from '../core/assets/types';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { disposeObject } from '../render/renderer';
import { layoutGallery, sectionOf, type LayoutItem } from './gallery/layout';
import { GalleryPanel } from './gallery/panel';
import { GalleryCameras } from './gallery/cameras';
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
  /** roles: label follows this bone each frame */
  head?: THREE.Object3D;
  lift?: number;
}

const ANIM_CYCLE_S = 2.5;
/** Game roles in display order (the 10 cast roles); any other character-section id follows. */
const ROLE_ORDER = ['santa', 'tax_agent', 'elite_agent', 'youtuber_kid', 'camera_dad', 'aunty', 'parent', 'kid_sleeping', 'grandpa', 'elf'];
/** Roles stand 3 tiles apart (1 tile = 1 m) on the camera's screen-right axis. */
const ROLE_PITCH = 3;
const ROLE_START = { x: 16, z: 0 };
/** Gap (m, screen-down) between the roles row and the props sections. */
const SECTION_GAP = 9;

/** ?gallery=1 — every registered asset in a labelled grid under the R1 night lighting. */
export class GalleryScene implements Scene {
  readonly id = 'gallery' as const;
  readonly three = new THREE.Scene();
  get camera(): THREE.Camera {
    return this.cams.active;
  }
  private ctx!: GameContext;
  private cams!: GalleryCameras;
  private rig!: LightRig;
  private entries: Entry[] = [];
  private labelLayer!: HTMLDivElement;
  private panel!: GalleryPanel;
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
    const yaw = THREE.MathUtils.degToRad(ctx.config.camera.yawDeg);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const down = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const start = new THREE.Vector3(ROLE_START.x, 0, ROLE_START.z);
    // Props sections are laid out in screen space (x = right, z = down) below the roles row.
    const origin = start.clone().addScaledVector(down, SECTION_GAP);
    const toWorld = (lx: number, lz: number) => origin.clone().addScaledVector(right, lx).addScaledVector(down, lz);
    const rest = layoutGallery(items.filter((i) => i.section !== 'character'), 34, 1.2, 3);
    const placed = [
      ...roleIds.map((id, i) => ({ id, ...(({ x, z }) => ({ x, z }))(start.clone().addScaledVector(right, i * ROLE_PITCH)) })),
      ...rest.placed.map((p) => ({ id: p.id, ...(({ x, z }) => ({ x, z }))(toWorld(p.x, p.z)) })),
    ];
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
      const entry: Entry = { id: p.id, inst: b.inst, obj: b.obj, label, anchor: new THREE.Vector3(p.x, b.size.y + 0.3, p.z), anims, animIdx: 0, kind };
      if (kind === 'role') {
        // Label rides on the model's own head bone, lifted just above the headgear.
        b.obj.updateMatrixWorld(true);
        const head = b.obj.getObjectByName('head');
        if (head) {
          const hy = head.getWorldPosition(new THREE.Vector3()).y;
          const sc = ctx.assets.def(p.id)?.scale ?? 2;
          entry.head = head;
          entry.lift = THREE.MathUtils.clamp(b.size.y - hy, 0.45 * sc, 1.3 * sc) + 0.1;
        }
      }
      this.entries.push(entry);
    }
    for (const h of rest.headers) {
      const el = document.createElement('div');
      el.className = 'gallery-label gallery-header';
      el.textContent = h.section.toUpperCase();
      this.labelLayer.appendChild(el);
      const w = toWorld(h.x - 1, h.z + 0.5);
      this.entries.push({ id: `#${h.section}`, inst: null, obj: new THREE.Object3D(), label: el, anchor: w, anims: [], animIdx: 0, kind: h.section === 'base' ? 'base' : 'other' });
    }

    // Same snow-shadow tile the game uses; a near-white ground blows out under the night rig + bloom.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#B9C8E8' }));
    ground.position.set(origin.x, -0.01, origin.z);
    ground.receiveShadow = true;
    this.three.add(ground);

    this.cams = new GalleryCameras(ctx, start);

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
      onCamera: (orbit) => this.cams.setMode(orbit ? 'orbit' : 'game'),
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
    this.cams.update(dt);
    this.rig.follow(this.cams.focus);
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
      if (e.head) this.tmp.setFromMatrixPosition(e.head.matrixWorld).y += e.lift ?? 1;
      else this.tmp.copy(e.anchor);
      this.tmp.project(this.cams.active);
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
    this.cams.dispose();
    this.panel.dispose();
    this.labelLayer.remove();
    disposeObject(this.three);
    this.three.clear();
  }
}
