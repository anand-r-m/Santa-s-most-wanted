/**
 * How an indoor watcher (the house parent) treats an occupied hiding spot. Pure logic; the brain calls it.
 * He stops short of it, never lingers next to it, skips pause points beside it, and keeps every search short.
 * Enemy types without an `indoor` block never get one of these, so outside enemies are unaffected.
 */
import { distToRect } from '../../systems/hiding';
import type { HideRect } from '../../world/roomPlan';
import type { Pt } from './brain';

export interface IndoorConfig {
  /** Longest search (walk + look). */
  searchMaxSeconds: number;
  lookSeconds: number;
  /** A search stops this far from an occupied spot. */
  standoff: number;
  /** He won't stand this close to an occupied spot for longer than `crowdSeconds`. */
  crowdRadius: number;
  crowdSeconds: number;
  /** Awareness drain multiplier while Santa is hidden. */
  hiddenDecayMul: number;
}

export class IndoorSense {
  /** The spot Santa is hidden in, or null. Set by the scene every frame. */
  occupied: HideRect | null = null;
  /** The current search was sent from outside (the kid screamed): the walk there isn't timed until Santa hides. */
  dispatched = false;
  private searched = 0;
  private lingered = 0;

  constructor(readonly cfg: IndoorConfig) {}

  near(p: Pt, radius: number): boolean {
    return this.occupied !== null && distToRect(p.x, p.z, this.occupied) <= radius;
  }

  /** A new search, or a new glimpse / noise during one. */
  restartSearch(): void {
    this.searched = 0;
  }

  /** Counts search time. `walkOver`: time to stop and look. `timeUp`: give up now. */
  search(dt: number): { walkOver: boolean; timeUp: boolean } {
    if (!this.dispatched || this.occupied) this.searched += dt;
    const max = this.cfg.searchMaxSeconds;
    return { walkOver: this.searched >= max - this.cfg.lookSeconds, timeUp: this.searched >= max - 1e-9 };
  }

  /** True once he has stood beside the occupied spot as long as he is allowed to. */
  lingering(dt: number, self: Pt, standing: boolean): boolean {
    if (!standing || !this.near(self, this.cfg.crowdRadius)) {
      this.lingered = 0;
      return false;
    }
    this.lingered += dt;
    if (this.lingered < this.cfg.crowdSeconds - 0.05) return false;
    this.lingered = 0;
    return true;
  }

  /** Index of the point to head for: from `from`, the first that isn't beside the occupied spot. */
  clearPoint(points: readonly Pt[], from: number): number {
    for (let i = 0; i < points.length; i++) {
      const j = (from + i) % points.length;
      if (!this.near(points[j]!, this.cfg.crowdRadius)) return j;
    }
    return from;
  }

  /** Index of the point farthest from the occupied spot (where to back off to). */
  farthestPoint(points: readonly Pt[]): number {
    const r = this.occupied;
    if (!r) return 0;
    let best = 0;
    points.forEach((p, i) => {
      if (distToRect(p.x, p.z, r) > distToRect(points[best]!.x, points[best]!.z, r)) best = i;
    });
    return best;
  }
}
