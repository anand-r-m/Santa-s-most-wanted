/**
 * "Christmas Spirit", the duel super (pure): the 0..1 meter, the perfect-dodge tracker (once per attack, dash only)
 * and the Reindeer Stampede (cinematic timer, damage, knockdown). Numbers: data/duels.json `spirit`.
 */
import type { DuelSim } from './duelSim';
import type { DuelEvent } from './duelTypes';

export interface SpiritConfig {
  gain: { hit: number; perfectDodge: number; hurt: number };
  bossGainMul: number;
  /** Share of the enemy's max HP one stampede takes. */
  damageFraction: number;
  bossDamageFraction: number;
  stunSeconds: number;
  knockback: number;
  cinematicSeconds: number;
  /** Seconds into the cinematic when the herd hits. */
  hitAt: number;
  dodgeSlow: { seconds: number; scale: number };
  hintSeconds: number;
  text: Record<'perfect' | 'shout' | 'meter' | 'slot' | 'hintDesktop' | 'hintTouch', string>;
}

export class SpiritMeter {
  value: number;

  constructor(private cfg: SpiritConfig, private isBoss: boolean, start = 0, private gainMul = 1) {
    this.value = Math.min(1, Math.max(0, start));
  }

  get full(): boolean {
    return this.value >= 1;
  }

  gain(kind: keyof SpiritConfig['gain']): void {
    const v = this.value + this.cfg.gain[kind] * this.gainMul * (this.isBoss ? this.cfg.bossGainMul : 1);
    this.value = v > 0.999 ? 1 : v; // ten 0.1 gains must fill it despite float error
  }

  empty(): void {
    this.value = 0;
  }
}

type Point = { x: number; z: number };

/**
 * Perfect dodge = the dash i-frames are up while an attack would have hit. "Would have" counts both where Santa is and
 * where he dashed from, so dashing out of an arc works as well as dashing through a projectile.
 */
export class DodgeTracker {
  /** Id of the enemy's current attack (bumped on every telegraph); projectiles and zones carry their own copy. */
  attack = 0;
  private from: Point | null = null;
  private last: Point | null = null;
  private counted = new Set<number>();

  /** Call once per frame with Santa's position and dash i-frames, before testing attacks. */
  track(x: number, z: number, dashing: boolean): void {
    if (!dashing) this.from = null;
    else if (!this.from) this.from = this.last ?? { x, z };
    this.last = { x, z };
  }

  /** True the first time attack `id` is dodged. `wouldHit` tests a position. */
  dodge(id: number, santa: Point, wouldHit: (p: Point) => boolean): boolean {
    if (!this.from || this.counted.has(id)) return false;
    if (!wouldHit(santa) && !wouldHit(this.from)) return false;
    this.counted.add(id);
    return true;
  }
}

/** Damage of one stampede against an enemy with `maxHp`. */
export function stampedeDamage(cfg: SpiritConfig, maxHp: number, isBoss: boolean): number {
  return Math.max(1, Math.round(maxHp * (isBoss ? cfg.bossDamageFraction : cfg.damageFraction)));
}

export interface StampedeState {
  t: number;
  hit: boolean;
}

/** Spend a full meter: breaks a net, cancels the enemy's attack and everything it has in the air. */
export function startStampede(sim: DuelSim, ev: DuelEvent[]): boolean {
  if (sim.outcome || sim.stampede || !sim.spirit.full) return false;
  sim.spirit.empty();
  sim.stampede = { t: 0, hit: false };
  if (sim.netLeft > 0) {
    sim.netLeft = 0;
    ev.push({ type: 'netBroken' });
  }
  sim.melee.reset();
  sim.charge = null;
  sim.pull = null;
  sim.hitStop = 0;
  sim.forms.balls.length = 0;
  sim.backupZone = null;
  sim.ai.stun(sim.o.cfg.spirit.stunSeconds);
  sim.o.santa.drive?.(0, 0);
  ev.push({ type: 'stampede' });
  return true;
}

/** Runs instead of the normal frame while the cinematic plays: only the herd (and Santa's hit i-frames) move. */
export function stampedeTick(sim: DuelSim, dt: number, ev: DuelEvent[]): void {
  const s = sim.stampede!, cfg = sim.o.cfg.spirit, santa = sim.o.santa, ai = sim.ai;
  s.t += dt;
  sim.o.health.update(dt);
  sim.enemy.update(dt);
  if (!s.hit && s.t >= cfg.hitAt) {
    s.hit = true;
    sim.bossInvulnLeft = 0; // a fresh phase change never eats the super
    const dx = ai.x - santa.x, dz = ai.z - santa.z;
    ai.stun(cfg.stunSeconds); // stunned = not armoured, so the knockdown shoves it
    sim.hurtEnemy(stampedeDamage(cfg, sim.enemy.maxHp, sim.isBoss), dx, dz, cfg.knockback, 'stampede', ev, true);
    ai.stun(cfg.stunSeconds); // over the shorter phase-change stun
    ev.push({ type: 'stun' });
  }
  if (s.t >= cfg.cinematicSeconds) sim.stampede = null;
}
