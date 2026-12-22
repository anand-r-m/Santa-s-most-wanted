import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { HomeWorld } from '../render/homeWorld';
import { cameraAt, HOME } from '../systems/homeConfig';
import { mountHomeUi, type HomeUi } from '../ui/home/homeUi';
import { setFade } from '../ui/fade';
import lightingJson from '../data/lighting.json';

/**
 * The home screen: Santa's cabin at night in live 3D (slow looping camera drift, falling snow) with the DOM menu on top.
 * PLAY / a Levels card runs a short sleigh take-off, then asks the game flow to fly to the region.
 */
export class HomeScene implements Scene {
  readonly id = 'home' as const;
  readonly three = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(HOME.camera.fov, 16 / 9, 0.5, 160);
  private ctx!: GameContext;
  private world!: HomeWorld;
  private lights!: LightRig;
  private ui: HomeUi | null = null;
  private focus = new THREE.Vector3(...HOME.camera.target);
  private look = new THREE.Vector3();
  private cleanups: (() => void)[] = [];
  private leaving: string | null = null;
  /** 0 = not fading; otherwise seconds into the quick fade used instead of the take-off. */
  private fadeOut = 0;

  async enter(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    const preset = parseLighting(lightingJson)[HOME.lighting];
    if (!preset) throw new Error(`home.json: unknown lighting preset "${HOME.lighting}"`);
    await ctx.assets.preload(HomeWorld.modelIds(HOME));
    this.lights = applyLighting(this.three, preset, { camDistance: 0, shadows: !ctx.mobile, shadowMapSize: ctx.config.render.shadowMapSize, shadowExtent: 26 });
    this.lights.follow(this.focus);
    this.world = new HomeWorld(ctx.assets, HOME, preset, ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount);
    this.world.onTakeoffDone = () => this.leaving && ctx.bus.emit('flow:event', { type: 'fly', regionId: this.leaving });
    this.three.add(this.world.root);
    // Gentle bloom only: the windows and string lights glow, nothing blows out.
    ctx.post.setBloomStrength(HOME.bloom);
    this.cleanups.push(
      () => ctx.post.setBloomStrength(ctx.post.baseBloomStrength),
      ctx.view.onResize((w, h) => this.resize(w, h)),
    );
    this.mountUi();
    const d = ctx.debug;
    if (d) this.cleanups.push(d.info('home', () => `${ctx.view.renderer.info.render.calls} calls · ${(ctx.view.renderer.info.render.triangles / 1000).toFixed(1)}k tris`));
    setFade(ctx.ui, 0);
  }

  private mountUi(): void {
    this.ui?.dispose();
    this.ui = mountHomeUi(this.ctx, {
      onPlay: (id) => {
        this.leaving = id;
        this.ui?.lock();
        // A brand-new game goes to the "breaking news" intro, which has its own whoosh into Region 1: just fade out.
        if (this.ctx.progress.needsIntro) this.fadeOut = 0.0001;
        else this.world.startTakeoff();
      },
      onWave: (on) => this.world.wave(on),
      // Reset progress: rebuild the menu (PLAY label, upgrades footer).
      onReset: () => this.mountUi(),
    });
  }

  /** The scene sits right of centre so the menu column on the left never covers the cabin. */
  private resize(w: number, h: number): void {
    const c = this.camera;
    c.aspect = w / h;
    const shift = this.ctx.mobile ? HOME.camera.shift.mobile : HOME.camera.shift.desktop;
    c.setViewOffset(w, h, -w * shift, 0, w, h);
    c.updateProjectionMatrix();
  }

  update(dt: number, t: number): void {
    const p = cameraAt(HOME.camera, t);
    const e = this.world.takeoff;
    // Take-off: the camera tips up to follow the sleigh into the sky.
    this.camera.position.set(p.x, p.y + e * 2, p.z);
    this.look.copy(this.focus);
    this.look.y += e * e * 9;
    this.camera.lookAt(this.look);
    this.world.update(dt, t, this.focus);
    if (this.fadeOut > 0) {
      this.fadeOut += dt;
      setFade(this.ctx.ui, Math.min(1, this.fadeOut / 0.6));
      if (this.fadeOut >= 0.6 && this.leaving) {
        const id = this.leaving;
        this.leaving = null;
        this.ctx.bus.emit('flow:event', { type: 'fly', regionId: id });
      }
    }
    if (e > HOME.takeoff.fadeFrom) setFade(this.ctx.ui, (e - HOME.takeoff.fadeFrom) / (1 - HOME.takeoff.fadeFrom));
  }

  exit(): void {
    // Sweep first: also frees the moon light's shadow map, which nothing below owns (BUGS.md S27).
    disposeObject(this.three);
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.ui?.dispose();
    this.ui = null;
    this.world.dispose();
    this.three.clear();
  }
}
