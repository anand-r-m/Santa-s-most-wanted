import { Clock } from './time';

export type FrameFn = (dt: number, elapsed: number) => void;

/** requestAnimationFrame loop. Pauses cleanly when the tab is hidden (Clock clamps dt). */
export class Loop {
  readonly clock = new Clock();
  private raf = 0;
  private running = false;

  constructor(private frame: FrameFn, private onError: (e: unknown) => void = (e) => console.error(e)) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.reset();
    const step = (t: number) => {
      if (!this.running) return;
      const dt = this.clock.tick(t);
      // Ask for the next frame first: one bad frame must not stop the loop (and freeze the screen) for good.
      this.raf = requestAnimationFrame(step);
      try {
        this.frame(dt, this.clock.elapsed);
      } catch (e) {
        this.onError(e);
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
