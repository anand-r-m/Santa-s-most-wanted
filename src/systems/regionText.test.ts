import { describe, expect, it } from 'vitest';
import { parseRegionText, REGION_TEXT } from './regionText';
import { auntyEffect } from './aunty';
import { grandpaTalkWake } from './grandpaWake';
import raw from '../data/regionText.json';

describe('regionText.json (R3/R4 lines live in data, BUGS.md B21)', () => {
  it('feeds the Aunty and grandpa result pops', () => {
    expect(auntyEffect('fail').pop).toBe(REGION_TEXT.kerala.aunty.fail);
    expect(grandpaTalkWake('okay').pop).toBe(REGION_TEXT.kerala.grandpa.okay);
    expect(REGION_TEXT.northPole.krampusTaunts).toHaveLength(4); // one per elf, the fifth starts the hunt
  });
  it('rejects a missing line', () => {
    const bad = { ...raw, northPole: { ...raw.northPole, hudLabel: undefined } };
    expect(() => parseRegionText(bad as never)).toThrow(/hudLabel/);
  });
});
