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

  async go(id: SceneId, params?: Record<string, unknown>): Promise<void> {
    if (this.switching) return;
    const next = this.make(id);
    this.switching = true;
    try {
      this.pendingPop = null;
      while (this.stack.length) this.stack.pop()!.exit();
      this.ctx.audio?.sceneLeaving();
      // Scene-scoped listeners are owned by scenes; keep the manager's own subscription.
      this.ctx.input.releaseAll();
      await next.enter(this.ctx, params);
      this.stack = [next];
      this.announce(params, true);
      if (this.ctx.ui) revealScene(JUICE.fade.seconds);
    } finally {
      this.switching = false;
    }
  }

  async push(id: SceneId, params?: Record<string, unknown>): Promise<void> {
    if (this.switching) return;
    const next = this.make(id);
    this.switching = true;
    try {
      // The current scene keeps running while the new one loads (it is usually behind a fade).
      await next.enter(this.ctx, params);
      this.current?.suspend?.();
      this.ctx.input.releaseAll();
      this.stack.push(next);
      this.announce(params, false);
    } finally {
      this.switching = false;
    }
  }

  private pop(result?: Record<string, unknown>): void {
    if (this.stack.length < 2) return;
    this.stack.pop()!.exit();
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
      s.update(dt, elapsed);
    }
    if (s.three && s.camera) this.ctx.post.render(s.three, s.camera, dt);
  }
}
