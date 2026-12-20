/**
 * Candy-cane combo: swing 1 → 2 → 3 (the third knocks back harder). Pressing during a swing buffers the next one;
 * pressing within `comboWindow` after a swing chains. The hit lands once per swing, at `hitAt` of its duration.
 */
import { angleDiff, yawTo } from '../../world/sight';
import type { MeleeConfig } from './combatConfig';

export interface MeleeHit {
  /** 1..3 */
  combo: number;
  knockback: number;
  damage: number;
}

export class MeleeCombo {
  /** Current / last swing's combo step (0 = none). */
  combo = 0;
  private t = 0;
  private swinging = false;
  private landed = false;
  private window = 0;
  private queued = false;
  private started = false;

  constructor(readonly cfg: MeleeConfig) {}

  get active(): boolean {
    return this.swinging;
  }
  /** 0..1 through the current swing. */
  get progress(): number {
    return this.swinging ? Math.min(1, this.t / this.cfg.seconds) : 0;
  }

  /** Attack pressed. */
  press(): void {
    if (this.swinging) {
      this.queued = true;
      return;
    }
    this.begin();
  }

  private begin(): void {
    this.combo = this.window > 0 && this.combo < 3 ? this.combo + 1 : 1;
    this.swinging = true;
    this.t = 0;
    this.landed = false;
    this.queued = false;
    this.window = 0;
    this.started = true;
  }

  /** True once per swing, on the frame it starts (VFX / sound / step forward). */
  takeStarted(): boolean {
    const s = this.started;
    this.started = false;
    return s;
  }

  /** Returns the hit that lands this frame, if any. */
  update(dt: number): MeleeHit | null {
    const c = this.cfg;
    let hit: MeleeHit | null = null;
    if (this.swinging) {
      this.t += dt;
      if (!this.landed && this.t >= c.seconds * c.hitAt) {
        this.landed = true;
        hit = { combo: this.combo, knockback: c.knockback[this.combo - 1]!, damage: c.damage[this.combo - 1]! };
      }
      if (this.t >= c.seconds) {
        this.swinging = false;
        this.window = c.comboWindow;
        if (this.combo >= 3) {
          this.combo = 0;
          this.window = 0;
          this.queued = false;
        } else if (this.queued) this.begin();
      }
    } else if (this.window > 0) {
      this.window -= dt;
      if (this.window <= 0) this.combo = 0;
    }
    return hit;
  }

  reset(): void {
    this.swinging = false;
    this.combo = 0;
    this.window = 0;
    this.queued = false;
  }
}

/** Is a circle (centre tx,tz radius tr) inside the swing's arc in front of (px,pz) facing `facing`? */
export function inMeleeArc(px: number, pz: number, facing: number, tx: number, tz: number, tr: number, range: number, arcDeg: number): boolean {
  const d = Math.hypot(tx - px, tz - pz);
  if (d - tr > range) return false;
  if (d < 0.25) return true;
  const half = (arcDeg * Math.PI) / 360;
  // Widen the arc for big / close targets so the cane never "misses" something touching Santa.
  const slack = Math.atan2(tr, d);
  return Math.abs(angleDiff(yawTo(px, pz, tx, tz), facing)) <= half + slack;
}
