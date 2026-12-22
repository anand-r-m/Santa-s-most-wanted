/** Krampus: the camera visit, and a hunt nobody can outrun. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel } from '../../world/levelLoader';
import { Mover } from '../../entities/enemies/mover';
import { moveAndCollide } from '../../world/collision';
import { EXTERIOR } from '../../systems/exteriorConfig';
import playerJson from '../../data/player.json';
import { huntSpeed, introWeight } from './krampusHunt';

const level = loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../../data/regions/r4_pole.json'), 'utf8')), 'r4_pole');

describe('Krampus before the fight', () => {
  it('the camera goes to him and comes back', () => {
    const i = EXTERIOR.krampus.intro;
    expect([introWeight(-1), introWeight(0), introWeight(i.seconds)]).toEqual([null, 0, null]);
    expect(introWeight(i.seconds / 2)).toBe(1);
  });

  it('starts slower than a running Santa, ends clearly faster', () => {
    expect(huntSpeed(0)).toBeLessThan(playerJson.runSpeed * 0.85);
    expect(huntSpeed(20)).toBeGreaterThan(playerJson.runSpeed * 1.1);
  });

  it.each(level.elves.map((e) => [e.id, e.tile] as const))('catches a Santa who runs away from %s non-stop', (_id, tile) => {
    const h = EXTERIOR.krampus.hunt, [yx, yz] = level.bossGate!.yardTile, dt = 1 / 30;
    const m = new Mover(level.grid, yx, yz + 1.2, 0.45, 0.4);
    let x = tile[0] + 0.5, z = tile[1] + 0.5, t = 0;
    while (Math.hypot(m.x - x, m.z - z) > h.catchRadius && t < h.forceSeconds) {
      t += dt;
      // Santa takes the direction (of 16) that leaves the most room between them.
      let best = { x, z }, bd = -1;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, r = moveAndCollide(level.grid, x, z, Math.sin(a) * playerJson.runSpeed * dt, Math.cos(a) * playerJson.runSpeed * dt, 0.3);
        const d = Math.hypot(r.x - m.x, r.z - m.z);
        if (d > bd) { bd = d; best = { x: r.x, z: r.z }; }
      }
      x = best.x; z = best.z;
      m.setGoal({ x, z });
      m.update(dt, huntSpeed(t));
    }
    expect(t).toBeGreaterThan(2);
    expect(t).toBeLessThan(h.forceSeconds - 5);
  });
});
