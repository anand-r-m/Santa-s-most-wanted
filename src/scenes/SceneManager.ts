import type { SceneId } from '../core/events';
import type { GameContext, Scene } from './Scene';

export type SceneFactory = () => Scene;

/** Swaps scenes, renders the active one through ctx.post. */
export class SceneManager {
  private factories = new Map<SceneId, SceneFactory>();
  private active: Scene | null = null;
  private switching = false;

  constructor(private ctx: GameContext) {
    ctx.bus.on('scene:change', ({ to, params }) => void this.go(to, params));
  }

  register(id: SceneId, f: SceneFactory): void {
    this.factories.set(id, f);
  }

  get current(): Scene | null {
    return this.active;
  }

  async go(id: SceneId, params?: Record<string, unknown>): Promise<void> {
    if (this.switching) return;
    const f = this.factories.get(id);
    if (!f) throw new Error(`No scene registered for "${id}"`);
    this.switching = true;
    try {
      this.active?.exit();
      this.active = null;
      // Scene-scoped listeners are owned by scenes; keep the manager's own subscription.
      this.ctx.input.releaseAll();
      const next = f();
      await next.enter(this.ctx, params);
      this.active = next;
    } finally {
      this.switching = false;
    }
  }

  frame(dt: number, elapsed: number): void {
    const s = this.active;
    if (!s) return;
    if (!this.ctx.pause.paused) s.update(dt, elapsed);
    if (s.three && s.camera) this.ctx.post.render(s.three, s.camera, dt);
  }
}
