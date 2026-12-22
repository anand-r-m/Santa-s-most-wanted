/** The whole run's numbers for the ending screen: sums over the per-region best stats + one overall rating. Pure. */
import type { RegionStats } from '../core/save';
import { RATING_ORDER, type RatingId } from './rating';

export interface RunTotals {
  delivered: number;
  right: number;
  duelsWon: number;
  elves: number;
  /** Mean of the best rating of every completed region, rounded half up (null before any region is done). */
  rating: RatingId | null;
}

export function overallRating(ratings: readonly RatingId[]): RatingId | null {
  if (ratings.length === 0) return null;
  const mean = ratings.reduce((s, r) => s + RATING_ORDER.indexOf(r), 0) / ratings.length;
  return RATING_ORDER[Math.min(RATING_ORDER.length - 1, Math.floor(mean + 0.5))]!;
}

export function runTotals(stats: Readonly<Record<string, RegionStats>>, completed: Readonly<Record<string, RatingId>>): RunTotals {
  const t: RunTotals = { delivered: 0, right: 0, duelsWon: 0, elves: 0, rating: overallRating(Object.values(completed)) };
  for (const id of Object.keys(completed)) {
    const s = stats[id];
    if (!s) continue;
    t.delivered += s.delivered;
    t.right += s.right;
    t.duelsWon += s.duelsWon;
    t.elves += s.elves;
  }
  return t;
}

/** A replay only overwrites a region's stats when it was at least as good as the best rating so far. */
export function betterOrEqual(next: RatingId, prev: RatingId | undefined): boolean {
  return prev === undefined || RATING_ORDER.indexOf(next) >= RATING_ORDER.indexOf(prev);
}
