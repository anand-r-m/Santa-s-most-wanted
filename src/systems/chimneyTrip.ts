/**
 * The exterior half of a delivery. Pure logic + bus:
 *   delivery:start → hop (onto the chimney) → sink (soot puff, fade to black) → inside [emits interior:enter]
 *   interior:exit → rise (out of the chimney, fade back in) → idle [emits delivery:complete]
 * The exterior scene reads `phase`, `u` (0..1 through the current phase) and `fade` to animate Santa.
 */
import type { EventBus } from '../core/events';
import type { TripTiming } from './interiorConfig';

export type TripPhase = 'idle' | 'hop' | 'sink' | 'inside' | 'rise';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class ChimneyTrip {
  phase: TripPhase = 'idle';
  houseId: string | null = null;
  t = 0;
  private offs: (() => void)[];

  constructor(private bus: EventBus, readonly timing: TripTiming) {
    this.offs = [
      bus.on('delivery:start', ({ houseId }) => this.begin(houseId)),
      bus.on('interior:exit', ({ houseId }) => {
        if (this.phase === 'inside' && houseId === this.houseId) this.go('rise');
      }),
    ];
  }

  get busy(): boolean {
    return this.phase !== 'idle';
  }

  private begin(houseId: string): void {
    if (this.busy) return;
    this.houseId = houseId;
    this.go('hop');
  }

  private go(p: TripPhase): void {
    this.phase = p;
    this.t = 0;
  }

  private duration(p: TripPhase): number {
    const tm = this.timing;
    return p === 'hop' ? tm.hopSeconds : p === 'sink' ? tm.sinkSeconds : p === 'rise' ? tm.riseSeconds : Infinity;
  }

  /** Progress 0..1 through the current timed phase. */
  get u(): number {
    const d = this.duration(this.phase);
    return Number.isFinite(d) ? (d > 0 ? clamp01(this.t / d) : 1) : 0;
  }

  /** Black overlay alpha: fades out at the end of the sink, black inside, fades in at the start of the rise. */
  get fade(): number {
    const f = Math.max(1e-6, this.timing.fadeSeconds);
    if (this.phase === 'sink') return clamp01((this.t - (this.timing.sinkSeconds - f)) / f);
    if (this.phase === 'inside') return 1;
    if (this.phase === 'rise') return 1 - clamp01(this.t / f);
    return 0;
  }

  update(dt: number): void {
    if (this.phase === 'idle' || this.phase === 'inside') return;
    this.t += dt;
    if (this.t < this.duration(this.phase)) return;
    const id = this.houseId!;
    if (this.phase === 'hop') this.go('sink');
    else if (this.phase === 'sink') {
      this.go('inside');
      this.bus.emit('interior:enter', { houseId: id });
    } else if (this.phase === 'rise') {
      this.go('idle');
      this.houseId = null;
      this.bus.emit('delivery:complete', { houseId: id });
    }
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs = [];
  }
}
