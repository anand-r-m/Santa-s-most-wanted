/** SET-UP ONLY debug shortcuts: arrange a situation, never fake the thing being tested. */
import { clearLine } from '../../world/pathfinding';
import type { Enemy } from '../../entities/enemies/enemy';
import { duel, exterior, sceneIds, type ExteriorView } from './game';
import type { BotGame } from './types';

export class Setup {
  constructor(private g: BotGame) {}

  private get ext(): ExteriorView {
    const e = exterior(this.g);
    if (!e) throw new Error(`setup: no exterior (stack ${sceneIds(this.g).join()})`);
    return e;
  }

  /** Back to the home screen with a fresh game (intro already seen unless `intro`). */
  freshHome(intro = false): void {
    this.g.progress.reset();
    this.g.progress.data.introSeen = !intro;
    this.g.progress.persist();
    this.g.ctx.pause.set('menu', false);
    // Already home: rebuild it, or its menu keeps the old progress.
    if (this.g.flow.state.name === 'home') this.g.bus.emit('scene:change', { to: 'home' });
    else this.g.bus.emit('flow:event', { type: 'toHome' });
  }

  jumpToRegion(regionId: string): void {
    this.g.bus.emit('flow:event', { type: 'enterRegion', regionId });
  }

  placeSanta(x: number, z: number): void {
    const m = this.ext.player.motion;
    m.x = x;
    m.z = z;
    m.vx = m.vz = 0;
  }

  /** Santa can't be seen, heard or caught. */
  calm(on: boolean): void {
    this.ext.stealth.undetectable = on;
  }

  /** Hold every enemy in place (stunned enemies never catch). */
  freezeEnemies(): void {
    for (const e of this.ext.stealth.enemies) e.stunLeft = 1e6;
  }

  /** A new enemy `dist` metres from Santa with a clear line to him, sent his way. */
  spawnNearSanta(type: string, dist = 1.3, avoid: Enemy | null = null): Enemy {
    const { stealth, player, level } = this.ext;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = player.x + Math.sin(a) * dist, z = player.z + Math.cos(a) * dist;
      if (!clearLine(level.grid, player.x, player.z, x, z, 0.3)) continue;
      if (avoid && Math.hypot(avoid.x - x, avoid.z - z) < 0.5) continue;
      const e = stealth.spawn(type, x, z);
      e.brain.dispatch(player.x, player.z);
      return e;
    }
    throw new Error(`setup: no free spot ${dist} m from Santa at ${player.x.toFixed(1)}, ${player.z.toFixed(1)}`);
  }

  setCookies(n: number): void {
    this.ext.duels.health.hp = n;
    this.g.bus.emit('player:health', { hp: n, max: this.ext.duels.health.max });
  }

  god(on: boolean): void {
    this.ext.duels.health.god = on;
  }

  setDawn(seconds: number): void {
    this.ext.region.system.dawn.secondsLeft = seconds;
  }

  /** The duel enemy has this much HP left (1 = the next hit wins). */
  weakenDuelEnemy(hp = 1): void {
    const d = duel(this.g);
    if (!d) throw new Error('setup: not in a duel');
    d.state.enemy.hp = hp;
  }
}
