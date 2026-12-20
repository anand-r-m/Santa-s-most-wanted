/**
 * The interior half of a delivery. Pure logic + bus:
 *   drop (down the flue, fade in) → sneak → [readLetter at the bedside table] → [placeGift at the tree]
 *   placing → ready (exit active)
 *   → [climb at the fireplace] climb (fade out) → out [emits interior:exit]
 *   caught (arrested): the flow stops; the arrest screen takes over.
 * The letter is required before the gift can be placed; M7 adds the gift choice after reading it.
 */
import type { EventBus } from '../core/events';
import type { FlowTiming } from './interiorConfig';

/** Where the player is in the objective chain: read the letter → place the gift → escape. */
export type Objective = 'read' | 'place' | 'escape';

export type FlowPhase = 'drop' | 'sneak' | 'placing' | 'ready' | 'climb' | 'out' | 'caught';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export class InteriorFlow {
  phase: FlowPhase = 'drop';
  t = 0;
  giftPlaced = false;
  letterRead = false;

  constructor(private bus: EventBus, readonly houseId: string, readonly timing: FlowTiming) {}

  /** Santa takes input. */
  get controllable(): boolean {
    return this.phase === 'sneak' || this.phase === 'ready';
  }

  /** The fireplace exit is open (only after the gift is under the tree). */
  get exitActive(): boolean {
    return this.phase === 'ready';
  }

  get canReadLetter(): boolean {
    return this.phase === 'sneak' && !this.letterRead;
  }

  /** The gift can only go under the tree once the letter has been read. */
  get canPlaceGift(): boolean {
    return this.phase === 'sneak' && this.letterRead;
  }

  get objective(): Objective {
    if (!this.letterRead) return 'read';
    return this.giftPlaced ? 'escape' : 'place';
  }

  private duration(): number {
    const tm = this.timing;
    switch (this.phase) {
      case 'drop': return tm.dropSeconds;
      case 'placing': return tm.placeSeconds;
      case 'climb': return tm.climbSeconds;
      default: return Infinity;
    }
  }

  /** Progress 0..1 through a timed phase (drop / placing / climb). */
  get u(): number {
    const d = this.duration();
    return Number.isFinite(d) ? (d > 0 ? clamp01(this.t / d) : 1) : 0;
  }

  /** Black overlay alpha: fades in during the drop, out at the end of the climb. */
  get fade(): number {
    const f = Math.max(1e-6, this.timing.fadeSeconds);
    if (this.phase === 'drop') return 1 - clamp01(this.t / f);
    if (this.phase === 'climb') return clamp01((this.t - (this.timing.climbSeconds - f)) / f);
    if (this.phase === 'out') return 1;
    return 0;
  }

  readLetter(): boolean {
    if (!this.canReadLetter) return false;
    this.letterRead = true;
    return true;
  }

  placeGift(): boolean {
    if (!this.canPlaceGift) return false;
    this.go('placing');
    return true;
  }

  climb(): boolean {
    if (!this.exitActive) return false;
    this.go('climb');
    return true;
  }

  caught(): void {
    if (this.phase !== 'out') this.go('caught');
  }

  private go(p: FlowPhase): void {
    this.phase = p;
    this.t = 0;
  }

  update(dt: number): void {
    if (!Number.isFinite(this.duration())) return;
    this.t += dt;
    if (this.t < this.duration()) return;
    if (this.phase === 'drop') this.go('sneak');
    else if (this.phase === 'placing') {
      this.giftPlaced = true;
      this.go('ready');
      this.bus.emit('interior:giftPlaced', { houseId: this.houseId });
    } else if (this.phase === 'climb') {
      this.go('out');
      this.bus.emit('interior:exit', { houseId: this.houseId });
    }
  }
}
