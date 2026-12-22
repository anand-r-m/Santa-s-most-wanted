/**
 * Base for the in-engine cutscenes (intro, ending): a 3D stage with one "set" per beat, camera cuts from data, DOM captions,
 * a cover (black / white wipe) between beats, sound cues and a Skip button that is always on screen. Subclasses build the sets
 * (`buildSets`) and decide what happens at the end (`complete`). The timeline itself is pure (systems/cinematic.ts).
 */
import * as THREE from 'three';
import type { SceneId } from '../../core/events';
import type { GameContext, Scene } from '../Scene';
import { h } from '../../ui/root';
import { captionsAt, coverAmount, poseAt, Timeline, type CinematicConfig, type Pose } from '../../systems/cinematic';
import { disposeObject } from '../../render/renderer';
import { setFade } from '../../ui/fade';

export interface BeatSet {
  group: THREE.Object3D;
  background: THREE.Color | THREE.Texture;
  /** Bloom strength while this beat shows (default: a gentle 0.3). */
  bloom?: number;
  enter?(): void;
  update(local: number, k: number, dt: number, t: number): void;
  /** Camera for beats with no `shots` in the data. */
  camera?(local: number, k: number): Pose;
  dispose?(): void;
}

export abstract class CinematicScene implements Scene {
  abstract readonly id: SceneId;
  readonly three = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 400);
  protected abstract readonly cfg: CinematicConfig;
  protected ctx!: GameContext;
  protected layer!: HTMLDivElement;
  protected tl!: Timeline;
  protected sets: BeatSet[] = [];
  protected cleanups: (() => void)[] = [];
  protected t = 0;
  protected current = -1;
  private shake = 0;
  private finished = false;
  private capKey = '';
  private caps!: HTMLDivElement;
  private bigs!: HTMLDivElement;
  private cover!: HTMLDivElement;
  private fov = 36;

  /** Build one set per beat (same order as the data). */
  protected abstract buildSets(params: Record<string, unknown>): Promise<BeatSet[]> | BeatSet[];
  /** The timeline ran out (or was skipped): leave through the game flow. */
  protected abstract complete(skipped: boolean): void;
  /** The DOM layer exists: add overlays to `this.layer` (they are removed with it). */
  protected onMounted(): void {}
  /** Every frame, after the set updated: drive DOM overlays. */
  protected frame(_index: number, _local: number, _dt: number): void {}

  protected get edge(): number {
    return this.cfg.params.coverEdge ?? 0.3;
  }

  async enter(ctx: GameContext, params: Record<string, unknown> = {}): Promise<void> {
    this.ctx = ctx;
    ctx.ui.el.classList.remove('in-duel');
    this.tl = new Timeline(this.cfg.beats);
    this.sets = await this.buildSets(params);
    if (this.sets.length !== this.cfg.beats.length) throw new Error(`${this.id}: ${this.sets.length} sets for ${this.cfg.beats.length} beats`);
    for (const s of this.sets) {
      s.group.visible = false;
      if (!this.three.children.includes(s.group)) this.three.add(s.group);
    }
    this.mountDom();
    this.onMounted();
    this.cleanups.push(ctx.view.onResize((w, hh) => {
      this.camera.aspect = w / hh;
      this.camera.updateProjectionMatrix();
    }), () => ctx.post.setBloomStrength(ctx.post.baseBloomStrength));
    if (this.cfg.music) ctx.audio.playMusic(this.cfg.music);
    this.enterBeat(0);
    this.apply(0, 0, 0);
    // The previous scene may have faded to black (home PLAY, the draft): the cutscene has its own cover.
    setFade(ctx.ui, 0);
    if (ctx.debug) {
      // ?debug=1: `__cineSeek(seconds)` fast-forwards the cutscene (for checking a beat without waiting for it).
      const w = window as unknown as { __cineSeek?: (s: number) => void };
      w.__cineSeek = (sec) => { for (let x = 0; x < sec && !this.finished; x += 0.05) this.update(0.05, 0); };
      this.cleanups.push(() => delete w.__cineSeek);
    }
  }

  private mountDom(): void {
    this.layer = this.ctx.ui.layer('cine');
    this.caps = h('div', { class: 'cine-caps' });
    this.bigs = h('div', { class: 'cine-bigs' });
    this.cover = h('div', { class: 'cine-cover' });
    const skip = h('button', { class: 'cine-skip interactive', type: 'button' }, this.cfg.skipLabel);
    skip.addEventListener('pointerdown', (e) => e.stopPropagation());
    skip.addEventListener('click', () => this.skip());
    this.layer.append(this.bigs, this.caps, this.cover, skip);
    // Tap anywhere, Esc or Enter skips (the Skip button is the visible way).
    const tap = h('div', { class: 'cine-tap interactive' });
    tap.addEventListener('pointerdown', () => this.skip());
    this.layer.prepend(tap);
    const key = (e: KeyboardEvent) => {
      if (e.repeat || (e.code !== 'Escape' && e.code !== 'Enter')) return;
      e.preventDefault();
      this.ctx.input.consume();
      this.skip();
    };
    window.addEventListener('keydown', key);
    this.cleanups.push(() => window.removeEventListener('keydown', key), () => this.layer.remove());
  }

  protected skip(): void {
    if (this.finished) return;
    this.tl.skipToEnd();
    // Show the last beat's final frame behind whatever comes next (the ending's results sit on it).
    const last = this.cfg.beats.length - 1;
    if (this.current !== last) this.enterBeat(last);
    this.apply(last, this.cfg.beats[last]!.seconds, 1, 0);
    this.end(true);
  }

  private end(skipped: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.complete(skipped);
  }

  /** A short camera kick (impacts). 0.05–0.3 is plenty. */
  protected kick(amount: number): void {
    if (!this.ctx.settings().reduceShake) this.shake = Math.max(this.shake, amount);
  }

  private enterBeat(i: number): void {
    this.current = i;
    for (const s of this.sets) s.group.visible = false;
    const set = this.sets[i]!;
    set.group.visible = true;
    this.three.background = set.background;
    this.ctx.post.setBloomStrength(set.bloom ?? 0.3);
    set.enter?.();
  }

  update(dt: number, _elapsed: number): void {
    if (this.finished) return;
    this.t += dt;
    const r = this.tl.step(Math.min(dt, 0.1));
    for (const i of r.entered) this.enterBeat(i);
    for (const id of r.sfx) this.ctx.bus.emit('audio:play', { id });
    const { index, local, k } = this.tl.at();
    this.apply(index, local, k, dt);
    if (r.finished) this.end(false);
  }

  private apply(index: number, local: number, k: number, dt = 0): void {
    const beat = this.cfg.beats[index]!;
    const set = this.sets[index]!;
    set.update(local, k, dt, this.t);
    const pose = poseAt(beat, local) ?? set.camera?.(local, k);
    if (pose) {
      this.camera.position.set(...pose.pos);
      if (this.shake > 0.001) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake;
        this.camera.position.y += (Math.random() - 0.5) * this.shake;
        this.shake *= Math.exp(-9 * dt);
      }
      this.camera.lookAt(...pose.look);
      if (pose.fov !== this.fov) {
        this.fov = this.camera.fov = pose.fov;
        this.camera.updateProjectionMatrix();
      }
    }
    this.frame(index, local, dt);
    this.paintCaptions(captionsAt(beat, local), index);
    const c = coverAmount(this.cfg.beats, index, local, this.edge);
    this.cover.style.opacity = String(c.amount);
    this.cover.dataset.colour = c.colour;
  }

  private paintCaptions(list: ReturnType<typeof captionsAt>, index: number): void {
    const key = `${index}|${list.map((c) => c.text).join('|')}`;
    if (key === this.capKey) return;
    this.capKey = key;
    this.caps.replaceChildren(...list.filter((c) => !c.big).map((c) => h('div', { class: 'cine-cap' }, ...(c.speaker ? [h('b', {}, `${c.speaker}: `)] : []), c.text)));
    this.bigs.replaceChildren(...list.filter((c) => c.big).map((c) => h('div', { class: 'cine-big' }, c.text)));
  }

  exit(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    for (const s of this.sets) {
      s.dispose?.();
    }
    const groups = new Set(this.sets.map((s) => s.group));
    for (const g of groups) disposeObject(g);
    this.three.clear();
    this.three.background = null;
  }
}
