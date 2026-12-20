import { describe, expect, it } from 'vitest';
import { layoutGallery, roleRow, sectionOf } from './layout';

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

describe('role row', () => {
  it('spaces roles evenly on the screen-right axis, centred', () => {
    const row = roleRow(10, 2.8, Math.PI / 4, 16, 0);
    expect(row).toHaveLength(10);
    const xs = row.map((p) => p.x);
    expect((xs[0]! + xs[9]!) / 2).toBeCloseTo(16);
    for (let i = 1; i < 10; i++) expect(Math.hypot(row[i]!.x - row[i - 1]!.x, row[i]!.z - row[i - 1]!.z)).toBeCloseTo(2.8);
  });

  it('puts base characters in their own section, after everything else', () => {
    expect(sectionOf(['character', 'base'])).toBe('base');
    expect(sectionOf(['character', 'enemy'])).toBe('character');
    const { headers } = layoutGallery([{ id: 'a', section: 'base', w: 1, d: 1 }, { id: 'b', section: 'vfx', w: 1, d: 1 }]);
    expect(headers.map((h) => h.section)).toEqual(['vfx', 'base']);
  });
});
