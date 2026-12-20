import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { CameraRig } from '../render/cameraRig';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { Snow } from '../render/particles/snow';
import { loadLevel, type Level } from '../world/levelLoader';
import { buildLevel, type BuiltLevel } from '../world/levelBuilder';
import { gridOverlay } from '../debug/gridOverlay';
import lightingJson from '../data/lighting.json';

const LEVELS = import.meta.glob('../data/regions/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export function levelJson(id: string): unknown {
  const hit = Object.entries(LEVELS).find(([path]) => path.endsWith(`/${id}.json`));
  if (!hit) throw new Error(`Unknown level "${id}" (have: ${Object.keys(LEVELS).map((p) => p.split('/').pop()).join(', ')})`);
  return hit[1];
}

/** Region exterior. M1: renders the level from JSON with a debug fly camera (WASD). Player arrives in M2. */
export class ExteriorScene implements Scene {
  readonly id = 'exterior' as const;
  readonly three = new THREE.Scene();
  private rig!: CameraRig;
  private ctx!: GameContext;
  private level!: Level;
  private built!: BuiltLevel;
  private lights!: LightRig;
  private snow: Snow | null = null;
  private overlay: THREE.Object3D | null = null;
  private cleanups: (() => void)[] = [];

  get camera(): THREE.Camera {
    return this.rig.camera;
  }

  async enter(ctx: GameContext, params?: Record<string, unknown>): Promise<void> {
    this.ctx = ctx;
    const id = (params?.level as string | undefined) ?? ctx.params.get('level') ?? 'r1_village';
    this.level = loadLevel(levelJson(id), `regions/${id}.json`);
    const presets = parseLighting(lightingJson);
    const preset = presets[this.level.lighting];
    if (!preset) throw new Error(`Level ${id}: unknown lighting preset "${this.level.lighting}"`);

    this.rig = new CameraRig(ctx.config.camera, ctx.mobile);
    this.cleanups.push(ctx.view.onResize((w, h) => this.rig.resize(w, h)));
    this.lights = applyLighting(this.three, preset, {
      camDistance: this.rig.distance,
      shadows: !ctx.mobile,
      shadowMapSize: ctx.config.render.shadowMapSize,
    });
    const l = this.level;
    await ctx.assets.preload([
      ...Object.values(l.legend).flatMap((e) => (e.model ? [e.model] : [])),
      ...l.houses.map((h) => h.model),
      ...l.props.map((p) => p.model),
      ...Object.values(l.chimneyModels ?? {}),
    ]);
    if (ctx.debug) for (const w of ctx.assets.warnings) console.warn(w);
    this.built = buildLevel(this.level, ctx.assets);
    this.three.add(this.built.root);
    if (preset.snow) {
      this.snow = new Snow(ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount);
      this.three.add(this.snow.points);
    }
    const [px, pz] = this.level.spawns.player;
    this.rig.snap(px + 0.5, pz + 0.5);

    const d = ctx.debug;
    if (d) {
      this.cleanups.push(
        d.info('level', () => `${this.level.id} ${this.level.grid.w}×${this.level.grid.h} · ${this.level.houses.length} houses`),
        d.info('draw', () => {
          const i = ctx.view.renderer.info;
          return `${i.render.calls} calls · ${(i.render.triangles / 1000).toFixed(1)}k tris · inst ${this.built.stats.instancedMeshes}/${this.built.stats.instances} · obj ${this.built.stats.objects}`;
        }),
        d.info('focus', () => `${this.rig.focus.x.toFixed(1)}, ${this.rig.focus.z.toFixed(1)} · pixel ${ctx.settings().pixelFilter ? 'on' : 'off'} (P) · grid (G)`),
        d.button('grid', () => this.toggleGrid()),
        d.button('pixel', () => this.togglePixel()),
        d.button('bloom', () => (ctx.post.bloomEnabled = !ctx.post.bloomEnabled)),
        d.button('gallery', () => (location.search = '?gallery=1&debug=1')),
      );
    }
  }

  private toggleGrid(): void {
    if (this.overlay) {
      this.three.remove(this.overlay);
      disposeObject(this.overlay);
      this.overlay = null;
    } else {
      this.overlay = gridOverlay(this.level.grid);
      this.three.add(this.overlay);
    }
  }

  private togglePixel(): void {
    this.ctx.bus.emit('settings:changed', { pixelFilter: !this.ctx.settings().pixelFilter });
  }

  update(dt: number, t: number): void {
    const { input, config } = this.ctx;
    if (input.pressed('debugPixel')) this.togglePixel();
    if (input.pressed('debugGrid') && this.ctx.debug) this.toggleGrid();
    // M1 debug fly-around: move the focus in screen space. Replaced by the player in M2.
    const a = input.axis();
    if (a.x || a.y) {
      const sp = config.debug.flySpeed * dt;
      const g = this.rig.focus.clone();
      g.addScaledVector(this.rig.right, a.x * sp).addScaledVector(this.rig.forward, a.y * sp);
      this.rig.follow(g.x, g.z);
      this.rig.clamp(0, this.level.grid.w, 0, this.level.grid.h);
    }
    this.rig.update(dt);
    this.lights.follow(this.rig.focus);
    this.snow?.update(dt, t, this.rig.focus);
    for (const m of this.built.animated) m.update(dt);
    for (const u of this.built.updaters) (u.userData.update as (dt: number, t: number) => void)(dt, t);
  }

  exit(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.snow?.dispose();
    disposeObject(this.three);
    this.three.clear();
  }
}
