import { describe, expect, it } from 'vitest';
import { LETTERS, parseLetters, pickLetter } from './letters';

describe('kid letters', () => {
  it('ships about six funny letters, each with text, signature and a wish', () => {
    expect(LETTERS.length).toBeGreaterThanOrEqual(6);
    for (const l of LETTERS) {
      expect(l.text.length).toBeGreaterThan(40);
      expect(l.from).not.toBe('');
      expect(l.wants).not.toBe('');
    }
  });

  it('the same house always holds the same letter; houses vary', () => {
    expect(pickLetter('r1:h1').id).toBe(pickLetter('r1:h1').id);
    expect(new Set(Array.from({ length: 30 }, (_, i) => pickLetter(`r1:h${i}`).id)).size).toBeGreaterThan(2);
  });

  it('rejects empty lists and duplicate ids', () => {
    expect(() => parseLetters({ letters: [] })).toThrow(/at least one/);
    const l = { id: 'a', from: 'x', wants: 'y', text: 'z' };
    expect(() => parseLetters({ letters: [l, l] })).toThrow(/duplicate/);
  });
});
