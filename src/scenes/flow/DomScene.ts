import type { SceneId } from '../../core/events';
import type { FlowEvent } from '../../core/gameFlow';
import type { GameContext, Scene } from '../Scene';

/** Base for the full-screen DOM scenes (title, map, summary, draft, ending): no 3D, one opaque layer, keys + cleanups handled. */
export abstract class DomScene implements Scene {
  abstract readonly id: SceneId;
  readonly three = null;
  readonly camera = null;
  protected ctx!: GameContext;
  protected root!: HTMLDivElement;
  protected cleanups: (() => void)[] = [];
  /** CSS class of the layer. */
  protected abstract readonly cls: string;

  enter(ctx: GameContext, params?: Record<string, unknown>): void {
    this.ctx = ctx;
    ctx.ui.el.classList.remove('in-duel');
    this.root = ctx.ui.layer(`screen ${this.cls}`);
    this.build(params ?? {});
  }

  protected abstract build(params: Record<string, unknown>): void;

  update(dt: number, t: number): void {
    this.tick(dt, t);
  }

  protected tick(_dt: number, _t: number): void {}

  /** keydown handler by KeyboardEvent.code. */
  protected keys(map: Record<string, () => void>): void {
    const on = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const fn = map[e.code];
      if (!fn) return;
      e.preventDefault();
      this.ctx.input.consume();
      fn();
    };
    window.addEventListener('keydown', on);
    this.cleanups.push(() => window.removeEventListener('keydown', on));
  }

  protected flow(e: FlowEvent): void {
    this.ctx.bus.emit('flow:event', e);
  }

  exit(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.root.remove();
  }
}
