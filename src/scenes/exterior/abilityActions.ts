/**
 * Santa's three abilities: Snowball Volley, Coal Bomb, HO HO HO!. Pressing one checks the cooldown, starts it and
 * spawns the effect; update() flies the snowballs / bombs and applies hits. Kids and parents are never targets:
 * `hittableEnemies` excludes everything with hp 0. A snowball can still knock a YouTuber's phone away or cover a
 * camera lens (those have hp 0 but a `snowballRole`).
 */
import type { Enemy } from '../../entities/enemies/enemy';
import { aimDirection, aimPoint, pickTarget, type AimConfig } from '../../systems/combat/aim';
import type { AbilitiesConfig, AbilityId } from '../../systems/combat/combatConfig';
import { Cooldowns } from '../../systems/combat/cooldowns';
import { Bombs, fanDirections, inRadius, Snowballs, type Hitbox } from '../../systems/combat/projectiles';
import { raycast } from '../../world/sight';
import { hitboxOf, hittableEnemies, type CombatWorld } from './combatWorld';

export type SnowballRole = 'damage' | 'phone' | 'lens' | 'none';

export function snowballRole(e: Enemy): SnowballRole {
  if (!e.active || e.wrapped) return 'none';
  if (e.type.hp > 0) return 'damage';
  if (e.type.kind === 'streamer') return 'phone';
  if (e.type.kind === 'trap') return 'lens';
  return 'none';
}

export class AbilityActions {
  readonly cooldowns = new Cooldowns();
  readonly snowballs = new Snowballs();
  readonly bombs = new Bombs();
  private roles = new Map<string, Enemy>();

  constructor(private cfg: AbilitiesConfig, private aim: AimConfig, private w: CombatWorld) {}

  use(slot: 1 | 2 | 3, x: number, z: number, facing: number): AbilityId | null {
    const id: AbilityId = slot === 1 ? 'snowball' : slot === 2 ? 'coal_bomb' : 'ho_ho_ho';
    if (!this.cooldowns.ready(id)) {
      this.w.bus.emit('ability:denied', { id });
      return null;
    }
    const cd = slot === 1 ? this.cfg.snowball.cooldown : slot === 2 ? this.cfg.coalBomb.cooldown : this.cfg.hoHoHo.cooldown;
    this.cooldowns.start(id, cd);
    this.w.bus.emit('ability:used', { id, cooldown: cd });
    if (slot === 1) this.volley(x, z, facing);
    else if (slot === 2) this.lob(x, z, facing);
    else this.shout(x, z);
    return id;
  }

  private target(x: number, z: number, facing: number, extra: boolean): { id: string; x: number; z: number } | null {
    const hit = pickTarget(x, z, facing, hittableEnemies(this.w), this.aim);
    if (hit || !extra) return hit;
    // Nothing to fight: let a snowball find a phone or a camera lens.
    return pickTarget(x, z, facing, this.w.enemies.filter((e) => snowballRole(e) === 'phone' || snowballRole(e) === 'lens'), this.aim);
  }

  private volley(x: number, z: number, facing: number): void {
    const c = this.cfg.snowball;
    const dir = aimDirection(x, z, facing, this.target(x, z, facing, true));
    for (const d of fanDirections(dir.x, dir.z, c.count, c.fanDeg)) this.snowballs.spawn(x + d.x * 0.5, z + d.z * 0.5, d, c.speed, c.range);
    this.w.fight(x, z, c.noiseRadius, 'snowball');
  }

  private lob(x: number, z: number, facing: number): void {
    const c = this.cfg.coalBomb;
    const p = aimPoint(x, z, facing, this.target(x, z, facing, false), c.lobDistance);
    // Stop at walls so it never lands inside a house.
    const d = Math.hypot(p.x - x, p.z - z);
    let tx = p.x, tz = p.z;
    if (d > 0.01) {
      const hit = raycast(this.w.grid, x, z, (p.x - x) / d, (p.z - z) / d, d);
      if (hit < d) {
        tx = x + ((p.x - x) / d) * Math.max(0, hit - 0.3);
        tz = z + ((p.z - z) / d) * Math.max(0, hit - 0.3);
      }
    }
    this.bombs.lob(x, z, tx, tz, c.flightSeconds, c.arcHeight);
  }

  private shout(x: number, z: number): void {
    const c = this.cfg.hoHoHo;
    for (const e of inRadius(x, z, c.radius, hittableEnemies(this.w).map(hitboxOf))) {
      const en = this.w.enemies.find((q) => q.id === e.id)!;
      en.combat.stun(c.stunSeconds);
      en.lunge?.interrupt();
      this.w.onHit(en, en.x, en.z, 'hohoho');
    }
    this.w.vfx.ring(x, z, c.radius, '#F2C94C', 0.55);
    this.w.vfx.ring(x, z, c.radius * 0.6, '#D6342E', 0.4);
    this.w.shake(c.shake);
    this.w.bus.emit('noise:emitted', { x, z, radius: c.noise.radius, source: 'hohoho', boost: c.noise.awarenessBoost });
    this.w.fight(x, z, 0, 'hohoho');
  }

  update(dt: number): void {
    const w = this.w, grid = w.grid;
    this.roles.clear();
    const boxes: Hitbox[] = [];
    for (const e of w.enemies) {
      if (snowballRole(e) === 'none') continue;
      this.roles.set(e.id, e);
      boxes.push(hitboxOf(e));
    }
    const sb = this.cfg.snowball;
    for (const end of this.snowballs.update(dt, (tx, tz) => grid.isSolid(tx, tz), boxes, sb.hitRadius)) {
      w.vfx.splat(end.ball.x, end.ball.z);
      const e = end.hitId ? this.roles.get(end.hitId) : undefined;
      if (!e) continue;
      const role = snowballRole(e);
      if (role === 'damage') this.hurt(e, sb.damage, end.ball.vx, end.ball.vz, sb.knockback, 'snowball', sb.slow);
      else if (role === 'phone') e.disable('phone', sb.phoneSeconds);
      else if (role === 'lens') e.disable('lens', sb.lensSeconds);
      w.bus.emit('combat:hit', { x: end.ball.x, z: end.ball.z, kind: 'snowball', targetId: e.id });
    }
    const bc = this.cfg.coalBomb;
    for (const b of this.bombs.update(dt)) this.explode(b.x1, b.z1, bc);
    w.vfx.syncProjectiles(this.snowballs.balls, this.bombs.bombs, dt);
  }

  private explode(x: number, z: number, c: AbilitiesConfig['coalBomb']): void {
    const w = this.w;
    w.vfx.coalPoof(x, z);
    w.vfx.ring(x, z, c.radius, '#2B2B33', 0.35);
    w.clouds.add(x, z, c.cloud.radius, c.cloud.seconds);
    w.shake(c.shake);
    w.bus.emit('combat:hit', { x, z, kind: 'coal', targetId: '' });
    for (const hb of inRadius(x, z, c.radius, hittableEnemies(w).map(hitboxOf))) {
      const e = w.enemies.find((q) => q.id === hb.id)!;
      this.hurt(e, c.damage, e.x - x, e.z - z, c.knockback, 'coal', c.slow);
    }
    w.fight(x, z, c.noiseRadius, 'coal');
  }

  private hurt(e: Enemy, dmg: number, dx: number, dz: number, knock: number, kind: string, slow: { factor: number; seconds: number }): void {
    const l = Math.hypot(dx, dz) || 1;
    const r = e.hurt(dmg, dx / l, dz / l, knock);
    if (r !== 'defeated') e.combat.slow(slow.factor, slow.seconds);
    this.w.onHit(e, e.x, e.z, kind);
  }
}
