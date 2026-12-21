/** Every room template: parses, every key spot is reachable from the fireplace landing in every seeded plan, and hiding is plentiful. */
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../scenes/interior/rooms';
import { planRoom } from './roomPlan';
import { findPath } from './pathfinding';

const ids = Object.keys(ROOMS);
const tile = (p: { x: number; z: number }): [number, number] => [Math.floor(p.x), Math.floor(p.z)];

describe('room templates', () => {
  it('ships the R1, R2 and R3 room templates', () => {
    expect(ids.sort()).toEqual(['apartment', 'cabin_small', 'cottage_medium', 'farmhouse_long', 'kerala_home']);
  });

  for (const id of ids) {
    it(`${id}: spawn reaches the letter, tree, bed side, fireplace exit and the parent's whole patrol in 30 seeded plans`, () => {
      const T = ROOMS[id]!;
      for (let i = 0; i < 30; i++) {
        const p = planRoom(T, `${id}:${i}`);
        const g = p.grid;
        const reach = (to: [number, number], what: string) => expect(findPath(g, T.spawn, to).length, `${what} (seed ${i})`).toBeGreaterThan(0);
        const lt = tile(p.letter);
        const beside = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]): [number, number] => [lt[0] + dx, lt[1] + dz]).filter(([x, z]) => !g.isSolid(x, z));
        expect(beside.some((b) => findPath(g, T.spawn, b).length > 0), `letter table reachable (seed ${i})`).toBe(true);
        reach(T.tree.drop, 'tree drop');
        reach(T.kidSearch, 'bed side');
        const fire: [number, number] = [T.fireplace.tile[0], T.fireplace.tile[1] + 1];
        reach(fire, 'below the fireplace');
        p.patrol.forEach((q) => reach(tile(q), 'patrol point'));
        expect(p.cookies, 'cookies present').not.toBeNull();
      }
    });

    it(`${id}: has 4+ hiding spots, all opaque, and a parent that starts far from the fireplace`, () => {
      const T = ROOMS[id]!;
      const p = planRoom(T, `${id}:x`);
      expect(p.hides.length).toBeGreaterThanOrEqual(4);
      for (const h of p.hides) expect(p.grid.isOpaque(Math.floor((h.x0 + h.x1) / 2), Math.floor((h.z0 + h.z1) / 2)), `${h.id} blocks sight`).toBe(true);
      const s = p.patrol[0]!;
      expect(Math.hypot(s.x - (T.fireplace.tile[0] + 1), s.z - T.fireplace.tile[1])).toBeGreaterThan(9);
    });
  }

  it('farmhouse_long has two kid rooms (a second bed), a long hall and the letter in room A only', () => {
    const T = ROOMS.farmhouse_long!;
    expect(T.slots.some((s) => s.id === 'bed_b')).toBe(true);
    expect(T.w).toBeGreaterThanOrEqual(24);
    const letter = T.slots.find((s) => s.letter)!;
    expect(letter.tile[0]).toBeGreaterThanOrEqual(10);
    expect(letter.tile[0]).toBeLessThanOrEqual(16);
  });

  it('cabin_small is the tight one', () => {
    const area = (id: string) => ROOMS[id]!.tiles.join('').split('').filter((c) => !ROOMS[id]!.legend[c]!.wall).length;
    expect(area('cabin_small')).toBeLessThan(area('cottage_medium') * 0.75);
  });
});
