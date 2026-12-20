import { describe, expect, it } from 'vitest';
import { layoutGallery, sectionOf } from './layout';

describe('gallery layout', () => {
  it('orders sections and wraps rows without overlap', () => {
    const items = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, section: 'prop', w: 4, d: 2 })),
      { id: 'santa', section: 'character', w: 1, d: 1 },
    ];
    const { placed, headers } = layoutGallery(items, 12);
    expect(headers[0]!.section).toBe('character');
    expect(placed).toHaveLength(11);
    const props = placed.filter((p) => p.id.startsWith('p'));
    for (const p of props) expect(p.x + 2).toBeLessThanOrEqual(12 + 1e-9);
    // two props on the same row are at least their width apart
    const row0 = props.filter((p) => p.z === props[0]!.z);
    for (let i = 1; i < row0.length; i++) expect(row0[i]!.x - row0[i - 1]!.x).toBeGreaterThanOrEqual(4);
  });

  it('picks the section from tags', () => {
    expect(sectionOf(['r1', 'prop'])).toBe('prop');
    expect(sectionOf(['weird'])).toBe('weird');
    expect(sectionOf([])).toBe('misc');
  });
});
