/** Dawn rating: points for gifts and time, penalties for being spotted / waking kids. All numbers in data/progression.json. */
import { V, type Json } from '../data/validate';

export type RatingId = 'nice' | 'naughty' | 'legally_questionable';
/** Worst → best. */
export const RATING_ORDER: RatingId[] = ['legally_questionable', 'naughty', 'nice'];

export interface RatingConfig {
  points: { gift: number; rightGift: number; timeLeft: number; duelWon: number };
  penalties: { spotted: number; woken: number };
  thresholds: { nice: number; naughty: number };
  labels: Record<RatingId, string>;
  stamp: Record<RatingId, string>;
  colors: Record<RatingId, string>;
}

export interface RatingInput {
  delivered: number;
  right: number;
  spotted: number;
  woken: number;
  duelsWon: number;
  /** 0..1 of the dawn clock left. */
  timeFraction: number;
}

export function parseRating(raw: Json, file = 'progression.json'): RatingConfig {
  const v = new V(file);
  const o = v.obj(raw, 'rating');
  const nums = <K extends string>(x: Json, p: string, keys: readonly K[]): Record<K, number> => {
    const d = v.obj(x, p);
    return Object.fromEntries(keys.map((k) => [k, v.num(d[k], `${p}.${k}`, 0)])) as Record<K, number>;
  };
  const per = <T>(x: Json, p: string, f: (j: Json, q: string) => T): Record<RatingId, T> => {
    const d = v.obj(x, p);
    return Object.fromEntries(RATING_ORDER.map((k) => [k, f(d[k], `${p}.${k}`)])) as Record<RatingId, T>;
  };
  const thresholds = nums(o.thresholds, 'rating.thresholds', ['nice', 'naughty'] as const);
  if (thresholds.naughty >= thresholds.nice) v.fail('rating.thresholds', 'naughty must be below nice');
  return {
    points: nums(o.points, 'rating.points', ['gift', 'rightGift', 'timeLeft', 'duelWon'] as const),
    penalties: nums(o.penalties, 'rating.penalties', ['spotted', 'woken'] as const),
    thresholds,
    labels: per(o.labels, 'rating.labels', (j, q) => v.str(j, q)),
    stamp: per(o.stamp, 'rating.stamp', (j, q) => v.str(j, q)),
    colors: per(o.colors, 'rating.colors', (j, q) => v.color(j, q)),
  };
}

export function ratingScore(c: RatingConfig, s: RatingInput): number {
  const f = Math.min(1, Math.max(0, s.timeFraction));
  return s.delivered * c.points.gift + s.right * c.points.rightGift + f * c.points.timeLeft + s.duelsWon * c.points.duelWon
    - s.spotted * c.penalties.spotted - s.woken * c.penalties.woken;
}

export function rate(c: RatingConfig, s: RatingInput): RatingId {
  const p = ratingScore(c, s);
  return p >= c.thresholds.nice ? 'nice' : p >= c.thresholds.naughty ? 'naughty' : 'legally_questionable';
}

/** The better of two ratings (either may be missing). */
export function bestRating(a: RatingId | undefined, b: RatingId | undefined): RatingId | undefined {
  if (!a) return b;
  if (!b) return a;
  return RATING_ORDER.indexOf(a) >= RATING_ORDER.indexOf(b) ? a : b;
}
