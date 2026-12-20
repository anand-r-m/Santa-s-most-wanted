/**
 * The tax agent's handcuff grab: windup (standing still, ground marker shows the lane) → dash along the locked
 * direction → recover (the punish window) → cooldown. Pure; the Enemy moves with `vx/vz` and the combat loop applies damage.
 */
import type { AttackConfig } from '../../entities/enemies/enemyConfig';

export type LungePhase = 'idle' | 'windup' | 'dash' | 'recover';

export class Lunge {
  phase: LungePhase = 'idle';
  /** Locked dash direction. */
  dx = 0;
  dz = 0;
  /** Already hit Santa during this dash. */
  hit = false;
  vx = 0;
  vz = 0;
  private t = 0;
  private cd = 0;

  constructor(readonly cfg: AttackConfig) {}

  get busy(): boolean {
    return this.phase !== 'idle';
  }
  /** 0..1 through the windup (marker fill). */
  get windupProgress(): number {
    return this.phase === 'windup' ? Math.min(1, this.t / this.cfg.windupSeconds) : this.phase === 'idle' ? 0 : 1;
  }
  /** Total dash length (m): the marker's length. */
  get reach(): number {
    return this.cfg.dashSpeed * this.cfg.dashSeconds;
  }

  /**
   * @param wantStart chasing, sees Santa and is in range
   * @param toX,toZ vector to Santa (locked at windup start)
   */
  update(dt: number, wantStart: boolean, toX: number, toZ: number): void {
    this.vx = this.vz = 0;
    this.cd = Math.max(0, this.cd - dt);
    const c = this.cfg;
    if (this.phase === 'idle') {
      if (!wantStart || this.cd > 0) return;
      const l = Math.hypot(toX, toZ) || 1;
      this.dx = toX / l;
      this.dz = toZ / l;
      this.phase = 'windup';
      this.t = 0;
      this.hit = false;
      return;
    }
    this.t += dt;
    if (this.phase === 'windup' && this.t >= c.windupSeconds) {
      this.phase = 'dash';
      this.t = 0;
    }
    if (this.phase === 'dash') {
      this.vx = this.dx * c.dashSpeed;
      this.vz = this.dz * c.dashSpeed;
      if (this.t >= c.dashSeconds) {
        this.phase = 'recover';
        this.t = 0;
        this.vx = this.vz = 0;
      }
    } else if (this.phase === 'recover' && this.t >= c.recoverSeconds) {
      this.phase = 'idle';
      this.cd = c.cooldownSeconds;
    }
  }

  /** Stunned / defeated: drop the attack. */
  interrupt(): void {
    if (this.phase === 'idle') return;
    this.phase = 'idle';
    this.cd = this.cfg.cooldownSeconds;
    this.vx = this.vz = 0;
  }
}
