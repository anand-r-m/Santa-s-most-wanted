import { describe, expect, it } from 'vitest';
import { Grid } from './grid';
import { clearLine, findPath, nearestFree, smoothPath } from './pathfinding';

function grid(rows: string[]): Grid {
  const g = new Grid(rows[0]!.length, rows.length);
  rows.forEach((r, z) => [...r].forEach((c, x) => c === '#' && g.setSolid(x, z)));
  return g;
}

describe('A*', () => {
  it('goes straight on open ground', () => {
    const p = findPath(new Grid(10, 10), [0, 0], [5, 0]);
    expect(p).toHaveLength(6);
    expect(p[0]).toEqual([0, 0]);
    expect(p[5]).toEqual([5, 0]);
  });

  it('walks around a wall, never through it', () => {
    const g = grid([
      '.....',
      '.###.',
      '.#...',
      '.#.#.',
      '.....',
    ]);
    const p = findPath(g, [2, 2], [0, 0]);
    expect(p.length).toBeGreaterThan(0);
    for (const [x, z] of p) expect(g.isSolid(x, z)).toBe(false);
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!;
      expect(Math.max(Math.abs(ax - bx), Math.abs(az - bz))).toBe(1);
    }
  });

  it('does not cut corners diagonally', () => {
    const g = grid([
      '.#',
      '..',
    ]);
    // (0,0) → (1,1) diagonally would clip the wall at (1,0): must go via (0,1).
    expect(findPath(g, [0, 0], [1, 1])).toEqual([[0, 0], [0, 1], [1, 1]]);
  });

  it('returns [] when unreachable or the goal is solid', () => {
    const g = grid([
      '..#..',
      '..#..',
      '..#..',
    ]);
    expect(findPath(g, [0, 0], [4, 0])).toEqual([]);
    expect(findPath(g, [0, 0], [2, 1])).toEqual([]);
  });

  it('finds the optimal length on a detour', () => {
    const g = grid([
      '.......',
      '.#####.',
      '.......',
    ]);
    const p = findPath(g, [0, 2], [6, 0]);
    // Either way round: 2 straight steps to the wall's end column + 6 along the row (corners can't be cut) = 9 tiles.
    expect(p.length).toBe(9);
  });
});

describe('path helpers', () => {
  it('nearestFree snaps a blocked goal to a neighbour', () => {
    const g = grid(['...', '.#.', '...']);
    const t = nearestFree(g, 1, 1)!;
    expect(g.isSolid(t[0], t[1])).toBe(false);
    expect(Math.max(Math.abs(t[0] - 1), Math.abs(t[1] - 1))).toBe(1);
  });

  it('smoothPath collapses an open run to its ends but keeps corners around walls', () => {
    const open = new Grid(10, 10);
    expect(smoothPath(open, findPath(open, [0, 0], [6, 3]), 0.3)).toHaveLength(2);
    const g = grid([
      '.....',
      '####.',
      '.....',
    ]);
    const pts = smoothPath(g, findPath(g, [0, 0], [0, 2]), 0.3);
    expect(pts.length).toBeGreaterThan(2);
    for (let i = 1; i < pts.length; i++) expect(clearLine(g, ...pts[i - 1]!, ...pts[i]!, 0.3)).toBe(true);
  });
});
