/**
 * Lowers the render resolution when the device can't keep up (pure logic; main.ts applies the result).
 * Judged on the average of a few seconds of play. A step that doesn't help (the CPU is the limit) is taken back, and it
 * never climbs again on its own, so the picture doesn't pump.
 */
export interface AdaptiveConfig {
  /** Below this average it steps down. */
  minFps: number;
  windowSeconds: number;
  /** Resolution multipliers, best first. */
  steps: readonly number[];
  /** A step must raise the fps by at least this factor to stay. */
  gain: number;
}

/** Longer frames are hitches (loading, a tab switch), not the frame rate. */
const HITCH = 0.25;

export class AdaptiveDpr {
  private i = 0;
  private frames = 0;
  private time = 0;
  /** The fps that made us step down, until the step has been judged. */
  private before: number | null = null;
  private settled = false;

  constructor(private cfg: AdaptiveConfig) {}

  get scale(): number {
    return this.cfg.steps[this.i]!;
  }

  /** A scene change: start the average again (loading isn't play). */
  restart(): void {
    this.frames = this.time = 0;
  }

  /** `dt` = real seconds since the last frame. Returns true when `scale` changed. */
  frame(dt: number): boolean {
    if (this.settled || dt <= 0 || dt > HITCH) return false;
    this.frames++;
    this.time += dt;
    if (this.time < this.cfg.windowSeconds) return false;
    const fps = this.frames / this.time;
    this.restart();
    if (this.before !== null && fps < this.before * this.cfg.gain) {
      this.settled = true;
      this.i--;
      return true;
    }
    this.before = null;
    if (fps >= this.cfg.minFps) return false;
    if (this.i >= this.cfg.steps.length - 1) {
      this.settled = true;
      return false;
    }
    this.before = fps;
    this.i++;
    return true;
  }
}
