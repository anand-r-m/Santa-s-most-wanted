/** Data rule: the parent never pauses within `standoff` metres of a hiding spot, in any template or planned room. */
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../scenes/interior/rooms';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import { distToRect } from '../systems/hiding';
import { findPath } from './pathfinding';
import { planRoom } from './roomPlan';

const MIN = ENEMIES.types.parent!.indoor!.standoff;

describe('patrol pause points vs hiding spots', () => {
  for (const [id, T] of Object.entries(ROOMS)) {
    it(`${id}: every template route and planned room keeps ${MIN} m clear`, () => {
      const tree = { id: 'tree', tile: T.tree.tile, size: T.tree.size };
      const hides = [tree, ...T.slots.filter((s) => s.hide)].map((s) => ({ id: s.id, x0: s.tile[0], z0: s.tile[1], x1: s.tile[0] + s.size[0], z1: s.tile[1] + s.size[1] }));
      for (const route of T.patrols) {
        for (const [x, z] of route) for (const h of hides) expect(distToRect(x + 0.5, z + 0.5, h), `[${x},${z}] vs ${h.id}`).toBeGreaterThanOrEqual(MIN);
      }
      for (let i = 0; i < 30; i++) {
        const p = planRoom(T, `${id}:${i}`, i % 3 === 0 ? { toys: 1, patrolPoints: 2 } : undefined);
        expect(p.patrol.length).toBeGreaterThanOrEqual(2);
        for (const q of p.patrol) {
          for (const h of p.hides) expect(distToRect(q.x, q.z, h), `seed ${i}, ${h.id}`).toBeGreaterThanOrEqual(MIN);
          expect(findPath(p.grid, T.spawn, [Math.floor(q.x), Math.floor(q.z)]).length).toBeGreaterThan(0);
        }
      }
    });
  }
});
