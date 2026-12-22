/**
 * Wanted ("NAUGHTY") meter, levels 0–5. Internally a continuous heat value: level = floor(heat).
 * Spottings and events add whole points (`wanted:add`); a filming kid adds a little per second.
 * After `decayDelaySeconds` with nobody seeing Santa, heat drains at `decayPerSecond`.
 * WantedSystem emits `wanted:changed` on every level change; the HUD stars follow it.
 */
import type { EventBus } from '../core/events';
import type { WantedSpawnRow } from '../world/levelLoader';

export interface WantedConfig {
  max: number;
  decayDelaySeconds: number;
  decayPerSecond: number;
  /** Multiplies every rise (difficulty). Default 1. */
  gain?: number;
}

export class WantedMeter {
  heat = 0;
  /** Seconds since anyone last saw Santa. */
  unseen = 0;

  constructor(readonly cfg: WantedConfig) {}

  get level(): number {
    return Math.min(this.cfg.max, Math.floor(this.heat + 1e-9));
  }

  /** Progress towards the next level, 0..1 (1 at max). */
  get progress(): number {
    return this.level >= this.cfg.max ? 1 : this.heat - this.level;
  }

  add(amount: number): void {
    this.heat = Math.max(0, Math.min(this.cfg.max, this.heat + (amount > 0 ? amount * (this.cfg.gain ?? 1) : amount)));
    if (amount > 0) this.unseen = 0;
  }

  update(dt: number, seen: boolean): void {
    if (seen) {
      this.unseen = 0;
      return;
    }
    this.unseen += dt;
    if (this.unseen >= this.cfg.decayDelaySeconds) this.heat = Math.max(0, this.heat - this.cfg.decayPerSecond * dt);
  }

  set(level: number): void {
    this.heat = Math.max(0, Math.min(this.cfg.max, level));
  }
}

export class WantedSystem {
  readonly meter: WantedMeter;
  private last = 0;
  private off: () => void;

  constructor(private bus: EventBus, cfg: WantedConfig) {
    this.meter = new WantedMeter(cfg);
    this.off = bus.on('wanted:add', ({ amount }) => {
      this.meter.add(amount);
      this.sync();
    });
  }

  get level(): number {
    return this.meter.level;
  }

  update(dt: number, seen: boolean): void {
    this.meter.update(dt, seen);
    this.sync();
  }

  set(level: number): void {
    this.meter.set(level);
    this.sync();
  }

  /** Direct add for continuous sources (a filming kid, per frame). Discrete events use `wanted:add`. */
  add(amount: number): void {
    this.meter.add(amount);
    this.sync();
  }

  private sync(): void {
    const l = this.meter.level;
    if (l === this.last) return;
    const prev = this.last;
    this.last = l;
    this.bus.emit('wanted:changed', { level: l, prev });
  }

  dispose(): void {
    this.off();
  }
}

/**
 * Spawn-table rows newly reached when the level rose from `prevMax` (highest level reached so far) to `level`.
 * Each row fires once per region attempt, on the way up.
 */
export function rowsReached(table: WantedSpawnRow[], prevMax: number, level: number): WantedSpawnRow[] {
  return table.filter((r) => r.level > prevMax && r.level <= level);
}

/** The spawn point nearest Santa that is still at least `minDist` away (else the farthest one). */
export function pickSpawnPoint(points: [number, number][], px: number, pz: number, minDist: number): [number, number] | null {
  if (points.length === 0) return null;
  let best: [number, number] | null = null;
  let bd = Infinity;
  let far: [number, number] = points[0]!;
  let fd = -1;
  for (const p of points) {
    const d = Math.hypot(p[0] + 0.5 - px, p[1] + 0.5 - pz);
    if (d >= minDist && d < bd) {
      bd = d;
      best = p;
    }
    if (d > fd) {
      fd = d;
      far = p;
    }
  }
  return best ?? far;
}
