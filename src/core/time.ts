/** Frame clock: clamped dt (no huge steps after tab switches), time scale for pause/hit-stop. */
export class Clock {
  elapsed = 0;
  timeScale = 1;
  private last = -1;

  constructor(private maxDt = 1 / 20) {}

  /** Advance with a timestamp in ms (from rAF). Returns scaled dt in seconds. */
  tick(nowMs: number): number {
    if (this.last < 0) this.last = nowMs;
    const raw = Math.min((nowMs - this.last) / 1000, this.maxDt);
    this.last = nowMs;
    const dt = Math.max(0, raw) * this.timeScale;
    this.elapsed += dt;
    return dt;
  }

  reset(): void {
    this.last = -1;
  }
}

/** Frame-rate-independent exponential smoothing factor. */
export function damp(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}
