import { describe, expect, it } from 'vitest';
import { Grid } from '../../world/grid';
import { Mover } from './mover';

function walled(): Grid {
  const g = new Grid(12, 8);
  g.fillSolid(5, 0, 1, 6); // wall with a gap at the bottom
  return g;
}

describe('Mover', () => {
  it('walks around a wall to the goal and reports arrival', () => {
    const g = walled();
    const m = new Mover(g, 2.5, 1.5, 0.3, 0.5);
    m.setGoal({ x: 9.5, z: 1.5 });
    for (let i = 0; i < 600 && !m.arrived; i++) m.update(1 / 60, 3);
    expect(m.arrived).toBe(true);
    expect(Math.hypot(m.x - 9.5, m.z - 1.5)).toBeLessThan(0.3);
  });

  it('throttles repaths for a moving goal', () => {
    const g = new Grid(30, 30);
    const m = new Mover(g, 1.5, 1.5, 0.3, 0.5);
    for (let i = 0; i < 60; i++) {
      m.setGoal({ x: 20 + i * 0.1, z: 20 }); // goal drifts 6 m in 1 s
      m.update(1 / 60, 2);
    }
    expect(m.repaths).toBeGreaterThanOrEqual(1);
    expect(m.repaths).toBeLessThanOrEqual(3);
  });

  it('gives up on an unreachable goal (arrived) so the brain can move on', () => {
    const g = new Grid(10, 5);
    g.fillSolid(4, 0, 1, 5);
    const m = new Mover(g, 1.5, 1.5, 0.3, 0.5);
    m.setGoal({ x: 8.5, z: 2.5 });
    m.update(1 / 60, 2);
    expect(m.arrived).toBe(true);
    expect(m.x).toBe(1.5);
  });

  it('no goal: stands still and is not "arrived"', () => {
    const m = new Mover(new Grid(5, 5), 1.5, 1.5, 0.3, 0.5);
    m.setGoal(null);
    m.update(0.1, 3);
    expect(m.arrived).toBe(false);
    expect(m.vx).toBe(0);
  });
});
