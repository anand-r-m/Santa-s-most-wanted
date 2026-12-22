/** The scripted player: the bot's toolbox, but it steers smoothly with the analog stick and shows every press on screen. */
import { Driver } from '../debug/bot/driver';
import { body } from '../debug/bot/game';
import type { BotGame } from '../debug/bot/types';
import { findPath, nearestFree, smoothPath } from '../world/pathfinding';
import type { Action } from '../core/input/input';
import type { InputDisplay } from './inputDisplay';

export interface GoOptions { radius?: number; push?: number; timeoutMs?: number; stopWhen?: () => boolean }

export class Actor extends Driver {
  private ax = 0;
  private ay = 0;
  /** Which walk has the stick: a new walk, or stop(), ends the one before. */
  private walk = 0;

  constructor(g: BotGame, private show: InputDisplay) {
    super(g);
  }

  /** Run every frame: the stick is held (scene changes release all input) and drawn. */
  tick(): void {
    this.g.ctx.input.setVirtualAxis(this.ax, this.ay);
    this.show.axis(this.ax, this.ay);
  }

  override move(ax: number, ay: number): void {
    this.ax = ax;
    this.ay = ay;
  }

  override stop(): void {
    this.walk++;
    this.move(0, 0);
    this.g.ctx.input.setVirtualAxis(0, 0);
  }

  override steer(x: number, z: number, push = 1): void {
    const b = body(this.g);
    if (!b) return this.stop();
    const dx = x - b.player.x, dz = z - b.player.z, len = (Math.hypot(dx, dz) || 1) / push;
    this.move((dx * b.rig.right.x + dz * b.rig.right.z) / len, (dx * b.rig.forward.x + dz * b.rig.forward.z) / len);
  }

  override async tap(action: Action, ms = 60): Promise<void> {
    this.show.flash(action);
    this.g.ctx.input.setVirtual(action, true);
    await this.wait(ms);
    this.g.ctx.input.setVirtual(action, false);
    await this.frame();
  }

  /** Walk an A* path to a point. */
  async go(x: number, z: number, o: GoOptions = {}): Promise<void> {
    const mine = ++this.walk, radius = o.radius ?? 0.3, t = this.stopwatch();
    let path: [number, number][] = [], repathAt = 0, lastX = NaN, lastZ = NaN, stuck = false;
    try {
      for (;;) {
        const b = body(this.g);
        if (this.walk !== mine || !b || o.stopWhen?.() || Math.hypot(x - b.player.x, z - b.player.z) <= radius) return;
        const now = t(), p = b.player;
        if (now > (o.timeoutMs ?? 9000)) return console.warn(`[demo] go(${x}, ${z}) gave up at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        if (now >= repathAt) {
          // Caught on a corner since the last look: follow the tile centres instead of the shortcut.
          stuck = Math.hypot(p.x - lastX, p.z - lastZ) < 0.15;
          [lastX, lastZ, repathAt] = [p.x, p.z, now + 400];
          const from = b.grid && nearestFree(b.grid, Math.floor(p.x), Math.floor(p.z)), to = b.grid && nearestFree(b.grid, Math.floor(x), Math.floor(z));
          const tiles = b.grid && from && to ? findPath(b.grid, from, to) : [];
          path = b.grid && !stuck ? smoothPath(b.grid, tiles, 0.45).slice(1) : tiles.slice(1);
        }
        while (path.length > 1 && Math.hypot(path[0]![0] - p.x, path[0]![1] - p.z) < (stuck ? 0.15 : 0.3)) path.shift();
        const [wx, wz] = path.length > 1 ? path[0]! : [x, z];
        this.steer(wx, wz, o.push);
        await this.frame();
      }
    } finally {
      if (this.walk === mine) this.stop();
    }
  }

  /** Hold a screen direction for a while. */
  async hold(ax: number, ay: number, ms: number): Promise<void> {
    this.move(ax, ay);
    await this.wait(ms);
    this.stop();
  }
}
