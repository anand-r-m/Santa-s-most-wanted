import { describe, expect, it } from 'vitest';
import { distToRect, hideSpotAt, isTiptoeing } from './hiding';

const sofa = { id: 'sofa', x0: 3, z0: 5, x1: 5, z1: 6 };
const tree = { id: 'tree', x0: 8, z0: 1, x1: 9, z1: 2 };

describe('hiding spots', () => {
  it('distance to a footprint: 0 inside, straight and diagonal outside', () => {
    expect(distToRect(4, 5.5, sofa)).toBe(0);
    expect(distToRect(4, 7, sofa)).toBeCloseTo(1);
    expect(distToRect(6, 7, sofa)).toBeCloseTo(Math.SQRT2);
  });

  it('finds the nearest spot in range, none out of range', () => {
    expect(hideSpotAt([sofa, tree], 4, 6.5, 0.9)?.id).toBe('sofa');
    expect(hideSpotAt([sofa, tree], 8.5, 2.5, 0.9)?.id).toBe('tree');
    expect(hideSpotAt([sofa, tree], 6.5, 4, 0.9)).toBeNull();
    expect(hideSpotAt([], 4, 6, 5)).toBeNull();
  });

  it('only tiptoeing (or standing) counts: walking fast or running does not', () => {
    const tip = 1.7;
    expect(isTiptoeing(0, tip)).toBe(true);
    expect(isTiptoeing(tip, tip)).toBe(true);
    expect(isTiptoeing(4, tip)).toBe(false);
  });
});
