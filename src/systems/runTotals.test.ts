import { describe, expect, it } from 'vitest';
import { betterOrEqual, overallRating, runTotals } from './runTotals';

describe('overallRating', () => {
  it('is the rounded mean of the region ratings (best = nice)', () => {
    expect(overallRating([])).toBeNull();
    expect(overallRating(['nice', 'nice', 'nice', 'nice'])).toBe('nice');
    expect(overallRating(['legally_questionable', 'legally_questionable'])).toBe('legally_questionable');
    expect(overallRating(['nice', 'naughty', 'naughty', 'naughty'])).toBe('naughty');
    // 2 + 1 + 1 + 2 = mean 1.5 → rounds up
    expect(overallRating(['nice', 'naughty', 'naughty', 'nice'])).toBe('nice');
    expect(overallRating(['nice', 'legally_questionable'])).toBe('naughty');
  });
});

describe('runTotals', () => {
  it('sums the stats of completed regions only', () => {
    const t = runTotals(
      { a: { delivered: 5, right: 4, duelsWon: 1, elves: 0 }, b: { delivered: 6, right: 6, duelsWon: 2, elves: 0 }, c: { delivered: 9, right: 9, duelsWon: 9, elves: 9 } },
      { a: 'nice', b: 'naughty' },
    );
    expect(t).toEqual({ delivered: 11, right: 10, duelsWon: 3, elves: 0, rating: 'nice' });
  });
  it('a completed region with no stats (old save) counts as zero and an empty run has no rating', () => {
    expect(runTotals({}, { a: 'nice' })).toMatchObject({ delivered: 0, rating: 'nice' });
    expect(runTotals({}, {}).rating).toBeNull();
  });
  it('a replay only replaces the stats when it was at least as good', () => {
    expect(betterOrEqual('nice', undefined)).toBe(true);
    expect(betterOrEqual('naughty', 'nice')).toBe(false);
    expect(betterOrEqual('nice', 'nice')).toBe(true);
    expect(betterOrEqual('nice', 'naughty')).toBe(true);
  });
});
