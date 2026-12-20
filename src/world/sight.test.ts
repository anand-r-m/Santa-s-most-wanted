import { describe, expect, it } from 'vitest';
import { Grid } from './grid';
import { angleDiff, lineOfSight, raycast, yawTo } from './sight';

function grid(rows: string[]): Grid {
  // '#' = wall (solid + opaque), 'f' = fence (solid, see-through), '.' = open
  const g = new Grid(rows[0]!.length, rows.length);
  rows.forEach((r, z) => [...r].forEach((c, x) => {
    if (c === '#' || c === 'f') g.setSolid(x, z);
    if (c === '#') g.setOpaque(x, z);
  }));
  return g;
}

describe('line of sight', () => {
  const g = grid([
    '..........',
    '....#.....',
    '....#.....',
    '..........',
    '....f.....',
  ]);

  it('sees across open ground', () => {
    expect(lineOfSight(g, 0.5, 0.5, 9.5, 0.5)).toBe(true);
  });

  it('a wall blocks', () => {
    expect(lineOfSight(g, 1.5, 1.5, 8.5, 1.5)).toBe(false);
    expect(lineOfSight(g, 1.5, 2.5, 8.5, 2.5)).toBe(false);
  });

  it('fences are solid but see-through', () => {
    expect(g.isSolid(4, 4)).toBe(true);
    expect(lineOfSight(g, 1.5, 4.5, 8.5, 4.5)).toBe(true);
  });

  it('diagonal past the wall end is clear, through it is not', () => {
    expect(lineOfSight(g, 2.5, 3.5, 7.5, 3.5)).toBe(true);
    expect(lineOfSight(g, 2.5, 0.5, 6.5, 2.9)).toBe(false);
  });

  it('is symmetric', () => {
    expect(lineOfSight(g, 8.5, 1.5, 1.5, 1.5)).toBe(lineOfSight(g, 1.5, 1.5, 8.5, 1.5));
  });

  it('raycast returns the distance to the first opaque tile', () => {
    expect(raycast(g, 1.5, 1.5, 1, 0, 20)).toBeCloseTo(2.5, 5);
    expect(raycast(g, 1.5, 0.5, 1, 0, 3)).toBe(3);
    // out of bounds blocks
    expect(raycast(g, 1.5, 0.5, -1, 0, 20)).toBeCloseTo(1.5, 5);
  });

  it('the watcher’s own tile never blocks', () => {
    expect(raycast(g, 4.5, 1.5, 1, 0, 3)).toBe(3);
  });
});

describe('angles', () => {
  it('yaw 0 faces +z, π/2 faces +x', () => {
    expect(yawTo(0, 0, 0, 1)).toBeCloseTo(0);
    expect(yawTo(0, 0, 1, 0)).toBeCloseTo(Math.PI / 2);
  });
  it('angleDiff wraps', () => {
    expect(angleDiff(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(0.2);
    expect(angleDiff(-3, 3)).toBeCloseTo(Math.PI * 2 - 6);
  });
});
