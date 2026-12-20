import { describe, expect, it } from 'vitest';
import { loadLevel } from './levelLoader';
import { Grid } from './grid';

const base = {
  id: 't', name: 'Test', lighting: 'r1_night', dawnSeconds: 60,
  floors: { snow: { color: '#E8F0FF' }, path: { color: '#B9C8E8', y: -0.02 } },
  legend: { '.': { floor: 'snow' }, '=': { floor: 'path' }, '#': { floor: 'snow', solid: true, model: 'fence' } },
  tiles: ['#####', '#.=.#', '#.=.#', '#####'],
  houses: [{ id: 'h1', model: 'house', tile: [3, 1], size: [1, 1], target: true, lock: 'riddle' }],
  props: [{ model: 'snowman', tile: [1, 2], solid: true }],
  spawns: { player: [1, 1], enemies: [{ type: 'tax_agent', tile: [2, 2], patrol: [[2, 1], [2, 2]] }] },
};

describe('levelLoader', () => {
  it('builds the grid with walls, houses and solid props', () => {
    const l = loadLevel(base);
    expect(l.grid.w).toBe(5);
    expect(l.grid.h).toBe(4);
    expect(l.grid.isSolid(0, 0)).toBe(true);
    expect(l.grid.isSolid(1, 1)).toBe(false);
    expect(l.grid.isSolid(3, 1)).toBe(true); // house
    expect(l.grid.isSolid(1, 2)).toBe(true); // snowman
    expect(l.grid.floorAt(2, 1)).toBe('path');
    expect(l.houses[0]!.lock).toBe('riddle');
    expect(l.spawns.enemies[0]!.patrol).toHaveLength(2);
  });

  it('rejects ragged rows', () => expect(() => loadLevel({ ...base, tiles: ['###', '##'] })).toThrow(/tiles\[1\]/));
  it('rejects unknown legend chars', () => expect(() => loadLevel({ ...base, tiles: ['#####', '#.X.#', '#...#', '#####'] })).toThrow(/"X"/));
  it('rejects out-of-bounds tiles', () =>
    expect(() => loadLevel({ ...base, props: [{ model: 'a', tile: [9, 9] }] })).toThrow(/props\[0\].tile/));
  it('rejects a player inside a wall', () => expect(() => loadLevel({ ...base, spawns: { player: [0, 0] } })).toThrow(/spawns.player/));
  it('rejects bad lock kinds', () =>
    expect(() => loadLevel({ ...base, houses: [{ ...base.houses[0], lock: 'laser' }] })).toThrow(/lock/));
});

describe('Grid', () => {
  it('treats out of bounds as solid and maps world → tile', () => {
    const g = new Grid(3, 3);
    expect(g.isSolid(-1, 0)).toBe(true);
    expect(Grid.toTile(1.9, 0.1)).toEqual([1, 0]);
    g.fillSolid(0, 0, 2, 2);
    expect(g.countSolid()).toBe(4);
    expect(g.solidAtWorld(1.5, 1.5)).toBe(true);
    expect(g.solidAtWorld(2.5, 1.5)).toBe(false);
  });
});
