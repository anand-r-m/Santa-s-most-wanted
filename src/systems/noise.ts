/**
 * Santa's noise indoors. Pure logic: callers turn the returned Noise into a `noise:emitted` event, and
 * listeners decide whether they hear it with `hears()` from world/detection (distance ≤ noise radius + hearing).
 *   still or tiptoe → nothing · `walk` → the narrow band between · `run` (Santa's indoor walking gait) → footsteps
 *   dash → one big noise · stepping onto a toy → a big squeak (ToyField).
 */
import type { Noise } from '../world/detection';
import type { NoiseConfig } from './interiorConfig';

/** The gait thresholds follow Santa's run speed (upgrades make him faster, not louder while tiptoeing). */
export function scaleNoise(cfg: NoiseConfig, speedMul: number): NoiseConfig {
  return { ...cfg, silentBelow: cfg.silentBelow * speedMul, runAbove: cfg.runAbove * speedMul };
}

export type Gait = 'still' | 'walk' | 'run' | 'dash';

export function gaitFor(cfg: NoiseConfig, speed: number, dashing: boolean): Gait {
  if (dashing) return 'dash';
  if (speed < cfg.silentBelow) return 'still';
  return speed > cfg.runAbove ? 'run' : 'walk';
}

/** Footstep noise: one noise per step while moving, with the gait's radius and step interval. */
export class FootstepNoise {
  gait: Gait = 'still';
  private acc = 0;

  constructor(readonly cfg: NoiseConfig) {}

  radiusFor(gait: Gait): number {
    if (gait === 'walk') return this.cfg.walk.radius;
    if (gait === 'run') return this.cfg.run.radius;
    if (gait === 'dash') return this.cfg.dashRadius;
    return 0;
  }

  /** Returns the footstep made this frame, if any. The first step lands half an interval after starting. */
  update(dt: number, x: number, z: number, speed: number, dashing: boolean): Noise | null {
    const g = gaitFor(this.cfg, speed, dashing);
    const prev = this.gait;
    this.gait = g;
    // Dashes are a single noise (dash()); standing still resets the step rhythm.
    if (g === 'still' || g === 'dash') {
      this.acc = 0;
      return null;
    }
    const interval = g === 'run' ? this.cfg.run.interval : this.cfg.walk.interval;
    if (prev === 'still' || prev === 'dash') this.acc = interval / 2;
    this.acc += dt;
    if (this.acc < interval) return null;
    this.acc %= interval;
    return { x, z, radius: this.radiusFor(g), source: g };
  }

  dash(x: number, z: number): Noise {
    return { x, z, radius: this.cfg.dashRadius, source: 'dash' };
  }
}

export interface ToySpot {
  id: string;
  x: number;
  z: number;
}

/**
 * Toys on the floor. Stepping into one's step radius squeaks it (once per visit, then a cooldown).
 * Standing on a toy doesn't keep squeaking; walking off and back on does.
 */
export class ToyField {
  private inside = new Set<string>();
  private cool = new Map<string, number>();

  constructor(readonly toys: readonly ToySpot[], readonly cfg: NoiseConfig['toy']) {}

  /** Toys squeaked this frame. */
  update(dt: number, px: number, pz: number): ToySpot[] {
    const out: ToySpot[] = [];
    for (const t of this.toys) {
      const c = Math.max(0, (this.cool.get(t.id) ?? 0) - dt);
      this.cool.set(t.id, c);
      const on = Math.hypot(t.x - px, t.z - pz) <= this.cfg.stepRadius;
      if (on && !this.inside.has(t.id) && c <= 0) {
        out.push(t);
        this.cool.set(t.id, this.cfg.cooldown);
      }
      if (on) this.inside.add(t.id);
      else this.inside.delete(t.id);
    }
    return out;
  }

  noise(t: ToySpot): Noise {
    return { x: t.x, z: t.z, radius: this.cfg.radius, source: 'toy' };
  }

  /** Toys close enough to show their noise ring (approach warning). */
  near(px: number, pz: number): ToySpot[] {
    return this.toys.filter((t) => Math.hypot(t.x - px, t.z - pz) <= this.cfg.approachRadius);
  }
}
