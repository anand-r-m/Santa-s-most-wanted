/** Integration: real Enemy + DetectionSystem on the shipped R1 map (headless; placeholder models). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AssetRegistry } from '../../core/assets/registry';
import { parseAssets } from '../../core/assets/parse';
import { DetectionSystem } from '../../world/detection';
import { loadLevel } from '../../world/levelLoader';
import { parseEnemies } from './enemyConfig';
import { spawnLevelEnemies } from './spawn';
import type { Enemy } from './enemy';
import type { BrainEvent } from './brain';
import enemiesJson from '../../data/enemies.json';
import assetsJson from '../../data/assets.json';

const cfg = parseEnemies(enemiesJson);
const level = () => loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../../data/regions/r1_village.json'), 'utf8')), 'r1');

function world() {
  const l = level();
  const assets = new AssetRegistry(parseAssets(assetsJson), {}, null);
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const { enemies, traps } = spawnLevelEnemies(cfg, l, assets, rng);
  const det = new DetectionSystem(l.grid, cfg.detectionHz);
  for (const e of enemies) det.add(e.watcher);
  return { l, enemies, traps, det };
}

/** Runs the world with Santa standing at (sx, sz). Stops when `until` says so. Returns seconds taken.
 * `at` may be a function (Santa follows something). */
type Where = { x: number; z: number } | (() => { x: number; z: number });

function sim(w: ReturnType<typeof world>, at: Where, seconds: number, until: (e: Enemy, ev: BrainEvent[]) => boolean): number {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    const p = typeof at === 'function' ? at() : at;
    w.det.update(dt, { x: p.x, z: p.z, detectable: true });
    for (const e of w.enemies) if (until(e, e.update(dt, t))) return t;
  }
  return Infinity;
}

describe('R1 enemies (integration)', () => {
  it('a tax agent spots, chases and reaches Santa (the catch that starts a duel) standing on his patrol lane', () => {
    const w = world();
    const agent = w.enemies.find((e) => e.id === 'tax_agent#1')!;
    let spotted = false;
    const t = sim(w, { x: 10.5, z: 8.5 }, 40, (e, ev) => {
      if (e !== agent) return false;
      if (ev.includes('spotted')) spotted = true;
      return e.state === 'chase' && Math.hypot(e.x - 10.5, e.z - 8.5) <= cfg.catchRadius;
    });
    expect(spotted).toBe(true);
    expect(t).toBeLessThan(40);
  });

  it('the YouTuber kid films (never chases) when Santa stands in front of him', () => {
    const w = world();
    const kid = w.enemies.find((e) => e.id === 'youtuber_kid#1')!;
    // Santa keeps stepping into the kid's view, 1.5 m in front of him (until filming starts, then stands still).
    let santa = { x: 0, z: 0 };
    const inFront = () => (kid.state === 'film' ? santa : (santa = { x: kid.x + Math.sin(kid.facing) * 1.5, z: kid.z + Math.cos(kid.facing) * 1.5 }));
    const t = sim(w, inFront, 10, (e) => e === kid && e.state === 'film');
    expect(t).toBeLessThan(3);
    sim(w, santa, 2, () => false);
    expect(kid.state).toBe('film');
    expect(kid.canCatch).toBe(false);
  });

  it('a camera trap triggers, and its dad comes out of the house to search', () => {
    const w = world();
    const link = w.traps.find((l) => l.door[0] === 35)!;
    expect(link.responder?.active).toBe(false);
    // Trap at (37,9) looks north along column 37.
    const t = sim(w, { x: 37.5, z: 7.5 }, 5, (e, ev) => e === link.trap && ev.includes('trigger'));
    expect(t).toBeLessThan(5);
    link.responder!.dispatchFrom(link.door[0] + 0.5, link.door[1] + 0.5, 37.5, 7.5);
    expect(link.responder!.active).toBe(true);
    expect(link.responder!.state).toBe('search');
  });
});
