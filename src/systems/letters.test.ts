import { describe, expect, it } from 'vitest';
import { LETTERS, parseLetters, pickLetter, regionOfLevel } from './letters';
import { GIFTS } from './gifts';

describe('kid letters', () => {
  it('ships about ten funny letters, each with text, signature and a wish', () => {
    expect(LETTERS.length).toBeGreaterThanOrEqual(10);
    for (const l of LETTERS) {
      expect(l.text.length).toBeGreaterThan(40);
      expect(l.from).toContain(l.name);
      expect(l.list.length).toBeGreaterThan(0);
    }
  });

  it('every letter maps to an existing gift, and states its main wish in CAPS', () => {
    const ids = new Set(GIFTS.map((g) => g.id));
    for (const l of LETTERS) {
      expect(ids.has(l.wants), `${l.id} wants ${l.wants}`).toBe(true);
      expect(/\b[A-Z]{3,}\b/.test(l.text), `${l.id} has a CAPS wish`).toBe(true);
    }
  });

  it('has Kerala-flavoured letters for region 3, and none of them leak into region 1', () => {
    expect(LETTERS.filter((l) => l.region === 'r3').length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 60; i++) expect(pickLetter(`r1:h${i}`, 'r1').region).not.toBe('r3');
    expect(new Set(Array.from({ length: 40 }, (_, i) => pickLetter(`r3:h${i}`, 'r3').region)).has('r3')).toBe(true);
  });

  it('the same house always holds the same letter; houses vary', () => {
    expect(pickLetter('r1:h1', 'r1').id).toBe(pickLetter('r1:h1', 'r1').id);
    expect(new Set(Array.from({ length: 30 }, (_, i) => pickLetter(`r1:h${i}`, 'r1').id)).size).toBeGreaterThan(2);
  });

  it('reads the region from a level id', () => {
    expect(regionOfLevel('r3_backwaters')).toBe('r3');
    expect(regionOfLevel('test')).toBe('any');
  });

  it('rejects empty lists, duplicate ids and unknown regions', () => {
    const t = { dear: 'a', listTitle: 'b', close: 'c', signature: 'd' };
    const l = { id: 'a', name: 'x', age: 6, region: 'any', wants: 'y', text: 'z', list: [] };
    expect(() => parseLetters({ text: t, letters: [] })).toThrow(/at least one/);
    expect(() => parseLetters({ text: t, letters: [l, l] })).toThrow(/duplicate/);
    expect(() => parseLetters({ text: t, letters: [{ ...l, region: 'mars' }] })).toThrow(/region/);
  });
});
