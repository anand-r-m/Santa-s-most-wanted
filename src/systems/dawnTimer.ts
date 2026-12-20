/** Night countdown. Pure: update(dt) until it hits zero. */
export class DawnTimer {
  secondsLeft: number;

  constructor(readonly total: number) {
    this.secondsLeft = total;
  }

  get expired(): boolean {
    return this.secondsLeft <= 0;
  }

  /** 0 at nightfall → 1 at dawn. */
  get progress(): number {
    return 1 - this.secondsLeft / this.total;
  }

  update(dt: number): void {
    this.secondsLeft = Math.max(0, this.secondsLeft - dt);
  }
}

/** 0 until `warn` seconds remain, then smoothly 0 → 1 as the timer runs out (sky warming). */
export function dawnWarmth(secondsLeft: number, warn: number): number {
  const k = Math.min(1, Math.max(0, 1 - secondsLeft / warn));
  return k * k * (3 - 2 * k);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
