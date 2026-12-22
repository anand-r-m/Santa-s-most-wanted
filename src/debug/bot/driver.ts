/**
 * The bot's toolbox: frame-synchronised waits, real input, walking, state reads and the end-of-scenario checks.
 * Debug set-up shortcuts live in `d.setup` (setup.ts) and only arrange situations.
 */
import type { Action } from '../../core/input/input';
import { findPath, nearestFree, smoothPath } from '../../world/pathfinding';
import type { BotGame, CrashApi, CrashFailure, Expected, Resources } from './types';
import { blocked, keyEvent, keyFor, newPointerId, pointer, Stick } from './input';
import { body, duel, exterior, interior, pauseReasons, sceneIds } from './game';
import { Setup } from './setup';

export const crashApi = (): CrashApi | undefined => (window as unknown as { __crash?: CrashApi }).__crash;

export interface WalkOptions {
  radius?: number;
  timeoutMs?: number;
  /** Stop early (e.g. a prompt appeared, a duel started). */
  stopWhen?: () => boolean;
}

export class Driver {
  /** Name of the step running now (failure reports). */
  current = 'start';
  note = '';
  /** Uncaught errors seen by the bot itself. */
  readonly errors: string[] = [];
  readonly setup: Setup;
  private stick: Stick;

  constructor(readonly g: BotGame) {
    this.setup = new Setup(g);
    this.stick = new Stick(() => this.touch, g.ctx.config.player.touch.joystickRadius);
    window.addEventListener('error', (e) => this.errors.push(String(e.error?.stack ?? e.message)));
    window.addEventListener('unhandledrejection', (e) => this.errors.push(String((e.reason as Error | undefined)?.stack ?? e.reason)));
  }

  get touch(): boolean {
    return this.g.ctx.inputMode.kind === 'touch';
  }

  step(name: string): void {
    this.current = name;
    console.info(`[bot] ${name}`);
  }

  // --- waits ---
  /**
   * A stopwatch in game time: a slow frame counts for at most 50 ms, like the game's clamped dt, so timeouts and holds
   * mean the same on a loaded machine. Call it once per frame.
   */
  stopwatch(): () => number {
    let last = performance.now(), total = 0;
    return () => {
      const now = performance.now();
      total += Math.min(50, now - last);
      last = now;
      return total;
    };
  }


  /** One game frame (falls back to a timer if rAF stalls, so timeouts still fire). */
  frame(): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve();
      };
      const t = setTimeout(go, 200);
      requestAnimationFrame(go);
    });
  }

  async wait(ms: number): Promise<void> {
    const t = this.stopwatch();
    while (t() < ms) await this.frame();
  }

  async until<T>(cond: () => T, timeoutMs: number, label: string): Promise<NonNullable<T>> {
    const t = this.stopwatch();
    for (;;) {
      const v = cond();
      if (v) return v as NonNullable<T>;
      if (t() > timeoutMs) throw new Error(`timeout after ${timeoutMs} ms waiting for ${label} · ${JSON.stringify(this.state())}`);
      await this.frame();
    }
  }

  expect(cond: unknown, what: string): void {
    if (!cond) throw new Error(`expected ${what} · ${JSON.stringify(this.state())}`);
  }

  // --- keys, buttons ---
  keyDown(code: string): void {
    keyEvent('keydown', code);
  }
  keyUp(code: string): void {
    keyEvent('keyup', code);
  }
  async press(code: string, ms = 50): Promise<void> {
    this.keyDown(code);
    await this.wait(ms);
    this.keyUp(code);
    await this.frame();
  }

  /** Press an action the way the player would: a key, or the on-screen button on touch. */
  async tap(action: Action, ms = 50): Promise<void> {
    if (!this.touch) return this.press(keyFor(action), ms);
    const b = await this.clickable(`.tc-btn[data-action="${action}"]`, 3000);
    const id = newPointerId();
    pointer(b, 'pointerdown', true, id);
    await this.wait(ms);
    if (b.isConnected) pointer(b, 'pointerup', true, id);
    await this.frame();
  }

  find(selector: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(selector);
  }

  async clickable(selector: string, timeoutMs = 8000): Promise<HTMLElement> {
    let why = 'not in the DOM';
    const t = this.stopwatch();
    for (;;) {
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        const b = blocked(el);
        if (!b) return el;
        why = b;
      }
      if (t() > timeoutMs) throw new Error(`cannot click "${selector}": ${why} · ${JSON.stringify(this.state())}`);
      await this.frame();
    }
  }

  /** A real click on a visible, uncovered element (waits for it to become so). `times` = rapid repeated taps. */
  async click(selector: string, timeoutMs = 8000, times = 1): Promise<void> {
    const el = await this.clickable(selector, timeoutMs);
    for (let i = 0; i < times; i++) {
      if (i > 0 && blocked(el)) break; // a second tap can only land if the button is still there
      const id = newPointerId(), touch = this.touch;
      pointer(el, 'pointerdown', touch, id);
      pointer(el, 'pointerup', touch, id);
      el.click();
    }
    await this.frame();
  }

  /** Click a button by its visible label. */
  async clickText(selector: string, text: string, timeoutMs = 8000, times = 1): Promise<void> {
    const el = await this.until(() => [...document.querySelectorAll<HTMLElement>(selector)].find((e) => e.textContent?.includes(text)), timeoutMs, `"${text}"`);
    el.dataset.botPick = '1';
    try {
      await this.click(`${selector}[data-bot-pick]`, timeoutMs, times);
    } finally {
      delete el.dataset.botPick;
    }
  }

  /** The arrest paper is really on screen: in view, and nothing opaque is painted over it (even click-through covers). */
  async expectArrestVisible(): Promise<void> {
    await this.until(() => this.find('.arrest-screen.stamped'), 8000, 'the arrest paper to be stamped');
    await this.wait(700);
    const paper = this.find('.arrest-paper')!;
    const r = paper.getBoundingClientRect();
    this.expect(r.width > innerWidth * 0.4 && r.height > innerHeight * 0.4 && r.top >= -10 && r.bottom <= innerHeight + 10, `the arrest paper in view (${Math.round(r.top)}..${Math.round(r.bottom)} of ${innerHeight})`);
    const all = document.createElement('style');
    all.textContent = '*{pointer-events:auto!important}';
    document.head.append(all);
    try {
      for (const [fx, fy] of [[0.5, 0.5], [0.2, 0.2], [0.8, 0.8]] as const) {
        const stack = document.elementsFromPoint(r.x + r.width * fx, r.y + r.height * fy);
        this.expect(stack.some((e) => paper.contains(e)), 'the arrest paper under the probe point');
        for (const e of stack) {
          if (paper.contains(e) || e.contains(paper)) break;
          const bg = /rgba?\(([^)]+)\)/.exec(getComputedStyle(e).backgroundColor)?.[1]?.split(',') ?? [];
          let alpha = bg.length === 4 ? Number(bg[3]) : bg.length === 3 ? 1 : 0;
          for (let n: Element | null = e; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity);
          this.expect(alpha < 0.5, `nothing covering the arrest paper (found .${[...e.classList].join('.')} alpha ${alpha.toFixed(2)})`);
        }
      }
    } finally {
      all.remove();
    }
  }

  // --- movement ---
  /** Push the stick toward a world point for this frame. */
  steer(x: number, z: number, push = 1): void {
    const b = body(this.g);
    if (!b) return this.stick.release();
    let dx = x - b.player.x, dz = z - b.player.z;
    if (!this.touch) {
      // Keys give 8 directions: wobble between the two nearest ones, like a person does, instead of pressing into a corner.
      const a = (Math.floor(performance.now() / 90) * 0.618 % 1 - 0.5) * (Math.PI / 4), c = Math.cos(a), s = Math.sin(a);
      [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    }
    const len = (Math.hypot(dx, dz) || 1) / (this.touch ? push : 1); // keys have no half push
    this.stick.set((dx * b.rig.right.x + dz * b.rig.right.z) / len, (dx * b.rig.forward.x + dz * b.rig.forward.z) / len);
  }

  /** Screen-space stick input (x right, y up). */
  move(ax: number, ay: number): void {
    this.stick.set(ax, ay);
  }

  stop(): void {
    this.stick.release();
  }

  /** Walk Santa to a world position along an A* path, through the normal Input. */
  async walkTo(x: number, z: number, o: WalkOptions = {}): Promise<void> {
    const radius = o.radius ?? 0.35;
    const t = this.stopwatch();
    let path: [number, number][] = [];
    let repathAt = 0;
    try {
      for (;;) {
        const b = body(this.g);
        if (!b) throw new Error('walkTo: no walkable scene on top');
        const p = b.player;
        if (o.stopWhen?.() || Math.hypot(x - p.x, z - p.z) <= radius) return;
        const now = t();
        if (now > (o.timeoutMs ?? 30000)) throw new Error(`walkTo(${x.toFixed(1)}, ${z.toFixed(1)}) timed out at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        if (now >= repathAt) {
          repathAt = now + 1000;
          path = [];
          if (b.grid) {
            const from = nearestFree(b.grid, Math.floor(p.x), Math.floor(p.z)), to = nearestFree(b.grid, Math.floor(x), Math.floor(z));
            if (from && to) path = smoothPath(b.grid, findPath(b.grid, from, to), 0.3).slice(1);
          }
        }
        while (path.length > 1 && Math.hypot(path[0]![0] - p.x, path[0]![1] - p.z) < 0.3) path.shift();
        const wp = path.length > 1 ? path[0]! : [x, z] as const;
        this.steer(wp[0], wp[1]);
        await this.frame();
      }
    } finally {
      this.stop();
    }
  }

  // --- state ---
  get flowName(): string {
    return this.g.flow.state.name;
  }
  scenes(): string[] {
    return sceneIds(this.g);
  }
  get exterior() {
    return exterior(this.g);
  }
  get interior() {
    return interior(this.g);
  }
  get duel() {
    return duel(this.g);
  }
  /** Top scene is `id`. */
  on(id: string): boolean {
    return this.g.scenes.current?.id === id;
  }
  cookies(): number | null {
    return this.exterior?.duels.health.hp ?? null;
  }
  dawn(): number | null {
    return this.exterior?.region.system.dawn.secondsLeft ?? null;
  }
  pauses(): string[] {
    return pauseReasons(this.g);
  }
  state(): Record<string, unknown> {
    const s = this.g.flow.state;
    return { flow: s.name, attempt: s.name === 'region' ? s.attempt : undefined, scenes: this.scenes(), cookies: this.cookies(), dawn: this.dawn()?.toFixed(1), pause: this.pauses() };
  }

  sample(): Resources {
    (window as unknown as { gc?: () => void }).gc?.();
    const mem = this.g.ctx.view.renderer.info.memory;
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    return { listeners: this.g.bus.total(), geometries: mem.geometries, textures: mem.textures, dom: document.getElementsByTagName('*').length, heap: Math.round(heap / 1e5) / 10 };
  }

  failures(): CrashFailure[] {
    return crashApi()?.failures ?? [];
  }

  /** Modals, wipes and fades that are still covering the screen. */
  overlays(): string[] {
    const present = ['.arrest-screen', '.region-card', '.vs-card', '.dialogue-layer.on', '.letter-layer.on', '.gift-layer.on', '.riddle-layer.on', '.home-modal', '.pause-ui:not([hidden])', '.duel-wipe.closed'];
    const out = present.filter((s) => this.find(s));
    const fade = this.find('.fade-layer');
    if (fade && fade.style.visibility !== 'hidden' && Number(fade.style.opacity) > 0.05) out.push(`.fade-layer (opacity ${fade.style.opacity})`);
    return out;
  }

  /** The end-of-scenario assertion: expected flow + scene stack, nothing paused or covering, no recorded failures. */
  async assertClean(e: Expected): Promise<void> {
    this.stop();
    await this.wait(1200);
    this.expect(this.flowName === e.flow, `flow "${e.flow}"`);
    this.expect(this.scenes().join() === e.scenes.join(), `scene stack [${e.scenes.join()}]`);
    this.expect(this.pauses().length === 0, 'no pause reasons');
    const o = this.overlays();
    this.expect(o.length === 0, `no leftover overlay (found ${o.join(' ')})`);
    const f = this.failures();
    this.expect(f.length === 0, `no crash-recorder failures (got ${f.map((x) => `${x.code}: ${x.message}`).join(' | ')})`);
    this.expect(this.errors.length === 0, `no uncaught errors (got ${this.errors[0]?.slice(0, 300)})`);
  }

  releaseAll(): void {
    this.stop();
  }
}
