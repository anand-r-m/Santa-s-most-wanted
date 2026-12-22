/** Region 4: the agents and drones really patrol, and every elf (and the gate) is left unwatched long enough to be reached. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AssetRegistry } from '../../core/assets/registry';
import { parseAssets } from '../../core/assets/parse';
import { FACTORIES } from '../../render/procedural';
import { ENEMIES } from '../../scenes/exterior/stealthLoop';
import { difficultyEffects, tuneEnemies, type DifficultyId } from '../../systems/difficulty';
import { Modifiers } from '../../systems/modifiers';
import { createSearchlight, stepSearchlight } from '../../systems/searchlight';
import { visibility } from '../../world/detection';
import { loadLevel } from '../../world/levelLoader';
import assetsJson from '../../data/assets.json';
import { spawnLevelEnemies } from './spawn';

const DT = 1 / 20, SECONDS = 180;
const level = loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../../data/regions/r4_pole.json'), 'utf8')), 'r4_pole.json');

/** Per elf: how many separate unwatched spells of 5 s or more there are in three minutes, on the best tile beside it. */
function gaps(id: DifficultyId) {
  const mods = new Modifiers(difficultyEffects(id));
  const cfg = tuneEnemies(ENEMIES, mods);
  const { enemies } = spawnLevelEnemies(cfg, level, new AssetRegistry(parseAssets(assetsJson), FACTORIES, null), () => 0.5);
  const lights = level.searchlights.map((d) => createSearchlight(d, mods));
  const spots = [...level.elves.map((e) => ({ id: e.id, tile: e.tile })), { id: 'gate', tile: [level.bossGate!.tile[0], level.bossGate!.tile[1] + 1] as [number, number] }].map((e) => ({
    id: e.id,
    tiles: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: e.tile[0] + dx!, z: e.tile[1] + dz!, run: 0, n: 0, best: 0 })).filter((t) => !level.grid.isSolid(t.x, t.z)),
  }));
  const from = enemies.map((e) => [e.x, e.z] as const), moved = enemies.map(() => 0);
  for (let t = 0; t < SECONDS; t += DT) {
    enemies.forEach((e, i) => {
      e.update(DT, t);
      moved[i] = Math.max(moved[i]!, Math.hypot(e.x - from[i]![0], e.z - from[i]![1]));
    });
    for (const l of lights) stepSearchlight(l, DT, t, false, 8);
    const watchers = [...enemies.map((e) => e.watcher), ...lights.map((l) => l.watcher)];
    for (const s of spots) for (const c of s.tiles) {
      const seen = watchers.some((w) => visibility(level.grid, w.cfg.vision, w.cfg.awareness, w.pose, c.x + 0.5, c.z + 0.5, w.mods) > 0);
      if (!seen) {
        c.run += DT;
        c.best = Math.max(c.best, c.run);
        if (c.run >= 5 && c.run - DT < 5) c.n++;
      } else c.run = 0;
    }
  }
  return { moved, spots: spots.map((s) => ({ id: s.id, ...s.tiles.reduce((a, b) => (b.n > a.n || (b.n === a.n && b.best > a.best) ? b : a)) })) };
}

describe('North Pole patrols', () => {
  for (const id of ['easy', 'normal', 'hard'] as const) {
    it(`${id}: everyone patrols and every elf has safe moments`, () => {
      const g = gaps(id);
      for (const m of g.moved) expect(m).toBeGreaterThan(5);
      if (process.env.SHOW) console.log(id, g.spots.map((s) => `${s.id}: ${s.n}x, longest ${s.best.toFixed(1)}s`).join(' | '));
      for (const s of g.spots) {
        expect(s.best, `${s.id} longest unwatched spell`).toBeGreaterThanOrEqual(7);
        expect(s.n, `${s.id} spells of 5 s in three minutes`).toBeGreaterThanOrEqual(5);
      }
    });
  }
});
