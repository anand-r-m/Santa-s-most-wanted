import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import { applyLighting, parseLighting, type LightRig } from '../render/lighting';
import { HomeWorld } from '../render/homeWorld';
import { cameraAt, HOME } from '../systems/homeConfig';
import { CREDITS } from '../systems/frontEnd';
import { h } from '../ui/root';
import { setFade } from '../ui/fade';
import lightingJson from '../data/lighting.json';

/**
 * Scrolling credits over a calm snowy night: Santa's cabin from the home screen (slow camera drift, falling snow) with a kraft panel
 * that scrolls the credits (data/credits.json) and the credits music (data/audio.json). Skippable (button, Esc, Enter). Ends on the home screen.
 */
export class CreditsScene implements Scene {
  readonly id = 'credits' as const;
  readonly three = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(HOME.camera.fov, 16 / 9, 0.5, 160);
  private ctx!: GameContext;
  private world!: HomeWorld;
  private lights!: LightRig;
  private focus = new THREE.Vector3(...HOME.camera.target);
  private cleanups: (() => void)[] = [];
  private root!: HTMLDivElement;
  private viewport!: HTMLElement;
  private content!: HTMLElement;
  private y = 0;
  private dwell = 0;
  private fast = false;
  private done = false;
  private viewH = 0;
  private contentH = 0;

  async enter(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    ctx.ui.el.classList.remove('in-duel');
    const preset = parseLighting(lightingJson)[HOME.lighting];
    if (!preset) throw new Error(`home.json: unknown lighting preset "${HOME.lighting}"`);
    await ctx.assets.preload(HomeWorld.modelIds(HOME));
    this.lights = applyLighting(this.three, preset, { camDistance: 0, shadows: !ctx.mobile, shadowMapSize: ctx.config.render.shadowMapSize, shadowExtent: 26 });
    this.lights.follow(this.focus);
    this.world = new HomeWorld(ctx.assets, HOME, preset, ctx.mobile ? ctx.config.render.snowCountMobile : ctx.config.render.snowCount);
    this.three.add(this.world.root);
    ctx.post.setBloomStrength(HOME.bloom);
    this.cleanups.push(() => ctx.post.setBloomStrength(ctx.post.baseBloomStrength), ctx.view.onResize((w, hh) => {
      this.camera.aspect = w / hh;
      // The credits panel sits on the left, like the home menu: push the cabin to the right of it.
      const shift = ctx.mobile ? HOME.camera.shift.mobile : HOME.camera.shift.desktop;
      this.camera.setViewOffset(w, hh, -w * shift, 0, w, hh);
      this.camera.updateProjectionMatrix();
      this.measure();
    }));
    this.mountDom();
    setFade(ctx.ui, 0);
  }

  private mountDom(): void {
    const C = CREDITS;
    this.root = this.ctx.ui.layer('credits-ui');
    const block = (role: string, lines: string[]) => h('div', { class: 'cr-block' }, h('div', { class: 'cr-role' }, role), ...lines.map((l) => h('div', { class: 'cr-name' }, l)));
    this.content = h('div', { class: 'cr-content' },
      h('div', { class: 'cr-title' }, h('div', { class: 'cr-t1' }, C.title[0] ?? ''), h('div', { class: 'cr-t2' }, ...(C.title.slice(1).flatMap((l, i) => (i ? [h('br'), l] : [l]))))),
      ...C.sections.map((s) => block(s.role, s.lines)),
      h('div', { class: 'cr-small' }, ...C.closing.map((l) => h('p', {}, l))),
      h('div', { class: 'cr-end' }, C.theEnd),
      h('div', { class: 'cr-note' }, C.assetNote));
    this.viewport = h('div', { class: 'cr-viewport' }, this.content);
    const skip = h('button', { class: 'cine-skip interactive', type: 'button' }, C.skipLabel);
    skip.addEventListener('click', () => this.finish());
    const panel = h('div', { class: 'cr-panel' }, h('div', { class: 'cr-sheet' }, this.viewport, h('div', { class: 'cr-fade' })));
    this.root.append(panel, skip, h('div', { class: 'cr-hint' }, C.holdHint));
    // Hold (finger or mouse) to scroll faster.
    const down = () => (this.fast = true), up = () => (this.fast = false);
    panel.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        this.ctx.input.consume();
        this.finish();
      } else if (e.code === 'Space' || e.code === 'ArrowDown') this.fast = true;
    };
    const keyUp = (e: KeyboardEvent) => (e.code === 'Space' || e.code === 'ArrowDown') && (this.fast = false);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', keyUp);
    this.cleanups.push(() => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', keyUp);
      this.root.remove();
    });
  }

  private measure(): void {
    if (!this.viewport) return;
    this.viewH = this.viewport.clientHeight;
    this.contentH = this.content.scrollHeight;
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.ctx.bus.emit('flow:event', { type: 'creditsDone' });
  }

  update(dt: number, t: number): void {
    // The cabin drifts like on the home screen; the lights stay put.
    const p = cameraAt(HOME.camera, t);
    this.camera.position.set(p.x, p.y, p.z);
    this.camera.lookAt(this.focus);
    this.world.update(dt, t, this.focus);
    if (this.done) return;
    if (this.viewH === 0 || t < 0.5) this.measure();
    // Start below the panel, stop with the last block a bit above centre, hold for a moment, then go home.
    const end = this.contentH + this.viewH * 0.35;
    if (this.y < end) this.y = Math.min(end, this.y + CREDITS.scrollSpeed * (this.fast ? CREDITS.fastFactor : 1) * dt);
    else if ((this.dwell += dt) > 4) this.finish();
    this.content.style.transform = `translateY(${this.viewH * 0.9 - this.y}px)`;
  }

  exit(): void {
    // Sweep first: also frees the moon light's shadow map, which nothing below owns (BUGS.md S27).
    disposeObject(this.three);
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.world.dispose();
    this.three.clear();
  }
}
