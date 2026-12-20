/**
 * The sleeping kid's wake meter (0 asleep … 1 awake). Pure logic. It fills from noises the kid hears
 * (world/detection `hears`: distance ≤ noise radius + hearing), more for loud sources and less at the
 * edge of hearing, and decays slowly after a quiet spell. Full = woke (latched until sleep()).
 */
import { hears, type Noise } from '../world/detection';
import type { WakeConfig } from './interiorConfig';

export type WakeState = 'asleep' | 'stirring' | 'awake';

export class WakeMeter {
  value = 0;
  woke = false;
  private quiet = 0;
  private announced = false;

  constructor(readonly cfg: WakeConfig, public x: number, public z: number) {}

  get state(): WakeState {
    if (this.woke) return 'awake';
    return this.value >= this.cfg.stirringAt ? 'stirring' : 'asleep';
  }

  /** How much this noise would add (0 if not heard). */
  amountFor(n: Noise): number {
    const c = this.cfg;
    if (!hears({ radius: c.hearing }, { x: this.x, z: this.z, facing: 0 }, n)) return 0;
    const base = c.amounts[n.source] ?? 0;
    const reach = n.radius + c.hearing;
    const d = Math.hypot(n.x - this.x, n.z - this.z);
    const f = 1 + (c.farFactor - 1) * Math.min(1, reach > 0 ? d / reach : 1);
    return base * f;
  }

  /** Feed a noise; returns the amount added. */
  hear(n: Noise): number {
    if (this.woke) return 0;
    const a = this.amountFor(n);
    if (a <= 0) return 0;
    this.value = Math.min(1, this.value + a);
    this.quiet = 0;
    if (this.value >= 1) this.woke = true;
    return a;
  }

  update(dt: number): void {
    if (this.woke) return;
    this.quiet += dt;
    // Only the time past the quiet delay counts.
    const over = Math.min(dt, this.quiet - this.cfg.decayDelaySeconds);
    if (over > 0) this.value = Math.max(0, this.value - this.cfg.decayPerSecond * over);
  }

  /** True exactly once, after the meter fills. */
  takeWoke(): boolean {
    if (!this.woke || this.announced) return false;
    this.announced = true;
    return true;
  }

  /** Back to sleep (M7: talked your way out). */
  sleep(value = 0): void {
    this.woke = false;
    this.announced = false;
    this.value = Math.min(value, 0.99);
    this.quiet = 0;
  }
}
