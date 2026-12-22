import type { SceneId } from '../core/events';
import type { GameContext, Scene } from './Scene';
import { revealScene } from '../ui/sceneVeil';
import { JUICE } from '../systems/juice';

export type SceneFactory = () => Scene;

/**
 * Scene stack. `go` replaces the whole stack; `push` opens a scene on top and suspends the one below
 * (kept in memory, only its `background(dt)` runs); `pop` closes the top and resumes the one below.
 * Renders only the top scene through ctx.post.
 */
export class SceneManager {
  private factories = new Map<SceneId, SceneFactory>();
  private stack: Scene[] = [];
  private switching = false;
  private pendingPop: { result?: Record<string, unknown> } | null = null;

  /** A `go` that arrived while another scene was loading: runs right after it (the newest wins). */
  private queued: { id: SceneId; params?: Record<string, unknown> } | null = null;
  /** Crash recorder hook (main.ts). */
  onError: (code: string, err: unknown) => void = (code, err) => console.error(code, err);

  constructor(private ctx: GameContext) {
    ctx.bus.on('scene:change', ({ to, params }) => void this.go(to, params));
    ctx.bus.on('scene:push', ({ to, params }) => void this.push(to, params));
    // Deferred: the popping scene is usually mid-update when it asks.
    ctx.bus.on('scene:pop', ({ result }) => (this.pendingPop = { result }));
  }

  register(id: SceneId, f: SceneFactory): void {
    this.factories.set(id, f);
  }

  get current(): Scene | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  get depth(): number {
    return this.stack.length;
  }

  private make(id: SceneId): Scene {
    const f = this.factories.get(id);
    if (!f) throw new Error(`No scene registered for "${id}"`);
    return f();
  }

  /** Scene ids, bottom to top. */
  get ids(): string[] {
    return this.stack.map((s) => s.id);
  }

  /** A scene is loading. */
  get busy(): boolean {
    return this.switching;
  }

  /** Close a scene for good. A failing exit is reported but never blocks the switch, and using the scene afterwards is reported too. */
  private close(s: Scene): void {
    try {
      s.exit();
    } catch (e) {
      this.onError(`${s.id}.exit`, e);
    }
    const dead = (what: string) => () => this.onError('disposed-scene', new Error(`${s.id}.${what} called after exit`));
    s.update = dead('update');
    if (s.background) s.background = dead('background');
    if (s.resume) s.resume = dead('resume');
  }

  /**
   * Replace the whole stack. The game flow has already moved on when this is called, so it is never dropped: while another scene
   * is loading it waits for that load and then runs (quit during the chimney fade, a retry during the duel wipe…).
   */
  async go(id: SceneId, params?: Record<string, unknown>): Promise<void> {
    if (this.switching) {
      this.queued = { id, params };
      return;
    }
    const next = this.make(id);
    this.switching = true;
    try {
      this.pendingPop = null;
      while (this.stack.length) this.close(this.stack.pop()!);
      this.ctx.audio?.sceneLeaving();
      // Scene-scoped listeners are owned by scenes; keep the manager's own subscription.
      this.ctx.input.releaseAll();
      await next.enter(this.ctx, params);
      this.stack = [next];
      this.announce(params, true);
      if (this.ctx.ui && !this.queued) revealScene(JUICE.fade.seconds);
    } catch (e) {
      this.onError(`${id}.enter`, e);
    } finally {
      this.switching = false;
    }
    await this.runQueued();
  }

  async push(id: SceneId, params?: Record<string, unknown>): Promise<void> {
    if (this.switching) return;
    const next = this.make(id);
    this.switching = true;
    try {
      // The current scene keeps running while the new one loads (it is usually behind a fade).
      await next.enter(this.ctx, params);
      if (this.queued) this.close(next); // the player left meanwhile
      else {
        this.current?.suspend?.();
        this.ctx.input.releaseAll();
        this.stack.push(next);
        this.announce(params, false);
      }
    } catch (e) {
      this.onError(`${id}.enter`, e);
    } finally {
      this.switching = false;
    }
    await this.runQueued();
  }

  private async runQueued(): Promise<void> {
    const q = this.queued;
    this.queued = null;
    if (q) await this.go(q.id, q.params);
  }

  private pop(result?: Record<string, unknown>): void {
    if (this.stack.length < 2) return;
    this.close(this.stack.pop()!);
    this.ctx.audio?.sceneLeaving();
    this.ctx.input.releaseAll();
    this.current!.resume?.(result);
    this.announce(undefined, false);
  }

  /** Tell the audio system the scene stack changed (music, ambience, footstep surface). */
  private announce(params: Record<string, unknown> | undefined, replaced: boolean): void {
    const region = typeof params?.regionId === 'string' ? params.regionId : null;
    this.ctx.audio?.setScenes(this.stack.map((s) => s.id), region, replaced);
  }

  frame(dt: number, elapsed: number): void {
    if (this.pendingPop && !this.switching) {
      const p = this.pendingPop;
      this.pendingPop = null;
      this.pop(p.result);
    }
    const s = this.current;
    if (!s) return;
    if (!this.ctx.pause.paused) {
      for (let i = 0; i < this.stack.length - 1; i++) this.stack[i]!.background?.(dt);
      if (this.current === s) s.update(dt, elapsed);
    }
    // The update may have replaced the scene: drawing a closed one would upload its GPU data again.
    if (this.current !== s) return;
    if (s.three && s.camera) this.ctx.post.render(s.three, s.camera, dt);
  }
}
