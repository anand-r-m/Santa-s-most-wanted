/**
 * Reusable detection for any "watcher" (tax agent, kid, camera, interior parent, drone, searchlight, boss).
 * A watcher has a vision cone (range + angle) clipped by grid line of sight, a small 360° "near" circle,
 * and a hearing radius fed by noise events. Each builds an awareness meter 0 → 1: faster when the target
 * is close and centred, slower at the cone's edge; at 1 the target is spotted. Pure logic, no Three.js.
 * DetectionSystem runs every watcher at a fixed tick (default 10 Hz), not every frame.
 */
import { angleDiff, lineOfSight, yawTo, type SightGrid } from './sight';

export interface VisionConfig {
  range: number;
  /** Full cone angle in degrees. */
  angleDeg: number;
  /** 360° awareness radius (someone right behind you notices). 0 = none. */
  nearRadius: number;
}

export interface AwarenessConfig {
  /** Awareness per second for a perfect sighting (close, centred). */
  buildPerSecond: number;
  decayPerSecond: number;
  /** Build multiplier at the cone's edge (centre = 1). */
  edgeFactor: number;
  /** Build multiplier at max range (point blank = 1). */
  farFactor: number;
  /** Build multiplier inside the near circle when outside the cone. */
  nearFactor: number;
  /** Once spotted, the latch releases only when awareness decays to this. */
  releaseAt: number;
  /** Hearing a noise lifts awareness to at least this (never spots on its own). */
  noiseBump: number;
}

export interface HearingConfig {
  /** Heard when distance ≤ noise radius + this. 0 = deaf. */
  radius: number;
}

export interface WatcherConfig {
  vision: VisionConfig;
  awareness: AwarenessConfig;
  hearing: HearingConfig;
}

export interface Pose {
  x: number;
  z: number;
  /** Yaw: 0 faces +z, π/2 faces +x. */
  facing: number;
}

/** Per-tick multipliers a watcher's owner sets from its state (e.g. a chasing agent sees further). */
export interface SenseMods {
  range: number;
  angle: number;
  build: number;
}

export const NO_MODS: SenseMods = { range: 1, angle: 1, build: 1 };

/** How well the watcher sees the target right now: 0 (not at all) … 1 (point blank, dead centre). */
export function visibility(grid: SightGrid, v: VisionConfig, a: AwarenessConfig, pose: Pose, tx: number, tz: number, mods: SenseMods = NO_MODS): number {
  const dx = tx - pose.x, dz = tz - pose.z;
  const d = Math.hypot(dx, dz);
  const range = v.range * mods.range;
  const near = v.nearRadius * mods.range;
  if (d > Math.max(range, near)) return 0;
  const half = ((v.angleDeg * mods.angle) / 2) * (Math.PI / 180);
  const off = d < 1e-6 ? 0 : Math.abs(angleDiff(yawTo(pose.x, pose.z, tx, tz), pose.facing));
  let f = 0;
  if (off <= half && d <= range) {
    const distF = 1 + (a.farFactor - 1) * (d / range);
    const edgeF = half > 0 ? 1 + (a.edgeFactor - 1) * (off / half) : 1;
    f = distF * edgeF;
  }
  if (d <= near) f = Math.max(f, a.nearFactor);
  if (f <= 0) return 0;
  return lineOfSight(grid, pose.x, pose.z, tx, tz) ? f : 0;
}

/** The meter. `spotted` latches at 1 and releases at `releaseAt`. */
export class Awareness {
  value = 0;
  spotted = false;

  constructor(readonly cfg: AwarenessConfig) {}

  update(dt: number, vis: number, buildMul = 1): void {
    if (vis > 0) this.value += this.cfg.buildPerSecond * vis * buildMul * dt;
    else this.value -= this.cfg.decayPerSecond * dt;
    this.value = Math.min(1, Math.max(0, this.value));
    if (this.value >= 1) this.spotted = true;
    else if (this.value <= this.cfg.releaseAt) this.spotted = false;
  }

  hear(): void {
    this.value = Math.max(this.value, this.cfg.noiseBump);
  }

  /** A loud shock (HO HO HO!): add awareness directly. Never latches `spotted` by itself (that needs sight). */
  bump(amount: number): void {
    this.value = Math.max(this.value, Math.min(0.999, this.value + amount));
  }

  reset(): void {
    this.value = 0;
    this.spotted = false;
  }
}

export interface Noise {
  x: number;
  z: number;
  radius: number;
  source: string;
  /** Every watcher that hears it also gains this much awareness (0..1). */
  boost?: number;
}

export function hears(h: HearingConfig, pose: Pose, n: Noise): boolean {
  return h.radius > 0 && Math.hypot(n.x - pose.x, n.z - pose.z) <= n.radius + h.radius;
}

/** What a watcher knows after the last tick. Owners read it every frame. */
export interface Perception {
  awareness: number;
  spotted: boolean;
  /** Target visible this tick (in cone / near circle with line of sight). */
  sees: boolean;
  visibility: number;
  /** Target position when `sees`. */
  tx: number;
  tz: number;
  /** Last noise heard; the owner clears it once handled. */
  noise: Noise | null;
}

export interface Watcher {
  readonly cfg: WatcherConfig;
  readonly pose: Pose;
  readonly awareness: Awareness;
  readonly perception: Perception;
  mods: SenseMods;
  /** Disabled watchers are skipped (hidden responders, triggered traps). */
  enabled: boolean;
}

export function makeWatcher(cfg: WatcherConfig, pose: Pose): Watcher {
  return {
    cfg,
    pose,
    awareness: new Awareness(cfg.awareness),
    perception: { awareness: 0, spotted: false, sees: false, visibility: 0, tx: 0, tz: 0, noise: null },
    mods: { ...NO_MODS },
    enabled: true,
  };
}

export interface Target {
  x: number;
  z: number;
  /** False while hidden (inside a chimney, debug undetectable). */
  detectable: boolean;
}

export class DetectionSystem {
  readonly watchers = new Set<Watcher>();
  private noises: Noise[] = [];
  private acc = 0;
  readonly step: number;
  /** Ticks run so far (debug / tests). */
  ticks = 0;

  constructor(private grid: SightGrid, hz = 10) {
    this.step = 1 / hz;
  }

  add(w: Watcher): Watcher {
    this.watchers.add(w);
    return w;
  }

  remove(w: Watcher): void {
    this.watchers.delete(w);
  }

  noise(n: Noise): void {
    this.noises.push(n);
  }

  /** Accumulates dt and runs whole ticks. Returns how many ran this call. */
  update(dt: number, target: Target): number {
    this.acc += dt;
    let n = 0;
    while (this.acc >= this.step - 1e-9) {
      this.acc -= this.step;
      this.tick(this.step, target);
      n++;
      if (n >= 3) {
        this.acc = 0; // after a hitch, don't spiral
        break;
      }
    }
    return n;
  }

  tick(step: number, target: Target): void {
    this.ticks++;
    const noises = this.noises;
    this.noises = [];
    for (const w of this.watchers) {
      const p = w.perception;
      if (!w.enabled) {
        p.sees = false;
        p.visibility = 0;
        continue;
      }
      const vis = target.detectable ? visibility(this.grid, w.cfg.vision, w.cfg.awareness, w.pose, target.x, target.z, w.mods) : 0;
      w.awareness.update(step, vis, w.mods.build);
      for (const nz of noises) {
        if (hears(w.cfg.hearing, w.pose, nz)) {
          w.awareness.hear();
          if (nz.boost) w.awareness.bump(nz.boost);
          p.noise = nz;
        }
      }
      p.visibility = vis;
      p.sees = vis > 0;
      if (p.sees) {
        p.tx = target.x;
        p.tz = target.z;
      }
      p.awareness = w.awareness.value;
      p.spotted = w.awareness.spotted;
    }
  }
}
