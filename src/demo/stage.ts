/** The director: runs shots from demoScript.json, keeps takes safe (invisible god mode, frozen dawn), and logs marks for the recorder. */
import type { Camera } from 'three';
import { body } from '../debug/bot/game';
import type { Enemy } from '../entities/enemies/enemy';
import type { BotGame } from '../debug/bot/types';
import { Actor } from './actor';
import { InputDisplay } from './inputDisplay';
import { domAim, Overlay, worldAim, type Aim, type Point } from './overlay';
import type { Chapter, DemoScript, Line, Shot } from './script';

/** `cut`..`resume` = loading, removed from the video. `music` = the track from here on. Times in ms since `begin`. */
export interface Mark { t: number; kind: 'cut' | 'resume' | 'music' | 'chapter' | 'shot' | 'end'; value: string }

export class Stage {
  readonly o = new Overlay();
  readonly input = new InputDisplay(this.o.under);
  readonly d: Actor;
  readonly marks: Mark[] = [];
  /** Demo-only slow motion / freeze frame. */
  timeScale = 1;
  /** Santa can't lose cookies and the clock stands still (off for the arrest shot). */
  safe = true;
  /** The dawn clock shows this share of the night. */
  dawnLeft = 0.72;
  /** World points for `@name` targets. */
  readonly anchors = new Map<string, () => Point | null>();
  /** This enemy may chase but never quite reaches Santa. */
  leash: Enemy | null = null;
  private t0 = performance.now();
  private chapter!: Chapter;
  private current: Shot | null = null;
  private track = '';

  constructor(readonly g: BotGame, readonly script: DemoScript, readonly short: boolean, private title: [string, string, string]) {
    this.d = new Actor(g, this.input);
    const frame = g.scenes.frame.bind(g.scenes);
    g.scenes.frame = (dt, t) => frame(dt * this.timeScale, t);
    const tick = () => {
      this.keepSafe();
      this.d.tick();
      this.input.context(this.inputContext());
      this.input.update();
      this.o.update();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    this.anchors.set('santa', () => { const b = body(g); return b && { x: b.player.x, y: 0.9, z: b.player.z }; });
    this.anchors.set('foe', () => { const a = this.d.duel?.state.ai; return a ? { x: a.x, y: 1.1, z: a.z } : null; });
  }

  private keepSafe(): void {
    const e = this.d.exterior;
    if (!e?.duels || !e.region) return;
    const l = this.leash;
    if (l && Math.hypot(l.x - e.player.x, l.z - e.player.z) < 2.2) l.stunLeft = Math.max(l.stunLeft, 0.25);
    e.duels.health.god = this.safe;
    const dawn = e.region.system.dawn;
    if (this.safe) dawn.secondsLeft = dawn.total * this.dawnLeft;
  }

  private inputContext(): 'explore' | 'indoor' | 'duel' | 'none' {
    const id = this.g.scenes.current?.id;
    return id === 'exterior' ? 'explore' : id === 'interior' ? 'indoor' : id === 'duel' ? 'duel' : 'none';
  }

  // --- recorder marks ---
  begin(): void {
    this.t0 = performance.now();
    this.marks.length = 0;
    this.track = '';
  }
  mark(kind: Mark['kind'], value = ''): void {
    this.marks.push({ t: Math.round(performance.now() - this.t0), kind, value });
  }
  private music(track: string): void {
    if (track === this.track) return;
    this.track = track;
    this.mark('music', track);
  }

  // --- chapters and shots ---
  start(c: Chapter): void {
    this.chapter = c;
    this.current = null;
    this.clear();
    this.mark('chapter', c.id);
  }

  /** Load behind a plain cover; the recorder cuts this stretch out. `then` puts up what the viewer sees first. */
  async load(setup: () => Promise<void>, then?: () => void): Promise<void> {
    this.clear();
    this.d.stop(); // a walk still going from the last shot
    this.mark('cut');
    this.o.cover();
    this.timeScale = 1;
    this.leash = null;
    await setup();
    if (then) then();
    else this.o.uncover(false);
    await this.d.wait(150);
    this.mark('resume');
  }

  /** Chapter card over the load, then fade into the game. */
  async open(setup: () => Promise<void>): Promise<void> {
    await this.load(setup, () => this.o.chapter(this.chapter.title, this.chapter.sub));
    this.music(this.chapter.music);
    await this.d.wait(this.script.cardSeconds * 1000);
    this.o.uncover();
    await this.d.wait(250);
  }

  /** Is this shot left out of the cut being played? */
  skips(id: string): boolean {
    return this.short && !this.chapter.shots[id]?.short;
  }
  async shot(id: string, run: () => Promise<void>): Promise<void> {
    const s = this.chapter.shots[id];
    if (!s) throw new Error(`demoScript.json: chapter "${this.chapter.id}" has no shot "${id}"`);
    if (this.short && !s.short) return;
    this.current = s;
    this.mark('shot', id);
    this.music(s.music ?? this.chapter.music);
    await run();
    this.clear();
    this.timeScale = 1;
  }

  // --- words ---
  private line(id: string): Line {
    const l = this.current?.lines[id];
    if (!l) throw new Error(`demoScript.json: chapter "${this.chapter.id}" has no line "${id}" in this shot`);
    return l;
  }
  holdMs(id: string): number {
    return this.line(id).hold * 1000 * (this.short ? this.script.shortHold : 1);
  }
  private aim(target: string): Aim {
    if (!target.startsWith('@')) return domAim(target);
    const [name, size] = target.slice(1).split(':');
    const at = this.anchors.get(name!);
    if (!at) throw new Error(`demoScript.json: unknown world target "${target}"`);
    return worldAim(at, () => (this.g.scenes.current as { camera?: Camera } | null)?.camera ?? null, Number(size) || 130);
  }
  /** Put a line up and carry on. */
  show(id: string): void {
    const l = this.line(id);
    if (l.caption !== undefined) this.o.caption(l.caption.replace('{charge}', this.d.find('.arrest-charge-text')?.textContent ?? ''));
    this.o.callout(l.target ? this.aim(l.target) : null, l.label, l.above);
  }
  /** Put a line up for its hold time. */
  async say(id: string): Promise<void> {
    this.show(id);
    await this.d.wait(this.holdMs(id));
    this.o.callout(null);
  }
  /** Freeze the picture while a line is read. */
  async freeze(id: string, scale = 0): Promise<void> {
    this.timeScale = scale;
    await this.say(id);
    this.timeScale = 1;
  }
  clear(): void {
    this.o.caption(null);
    this.o.callout(null);
  }

  /** Glide the camera's view height (metres). */
  async zoom(to: number, ms: number, from?: number): Promise<void> {
    const b = body(this.g);
    if (!b) return;
    const a = from ?? b.rig.camera.top - b.rig.camera.bottom, t = this.d.stopwatch();
    for (;;) {
      const k = ms > 0 ? Math.min(1, t() / ms) : 1, e = k * k * (3 - 2 * k);
      b.rig.setViewHeight(a + (to - a) * e, innerWidth, innerHeight);
      if (k >= 1) return;
      await this.d.frame();
    }
  }

  logo(): void {
    this.o.logo(...this.title);
  }
  endCard(): void {
    this.o.endCard(this.title[0], this.title[1], this.script.end);
  }
}
