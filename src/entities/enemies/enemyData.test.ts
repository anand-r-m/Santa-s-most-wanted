import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnemies } from './enemyConfig';
import { parseArrest, chargeFor, nightClock } from '../../ui/arrestData';
import { parseAssets } from '../../core/assets/parse';
import { loadLevel } from '../../world/levelLoader';
import { findPath } from '../../world/pathfinding';
import enemiesJson from '../../data/enemies.json';
import arrestJson from '../../data/arrestCharges.json';
import assetsJson from '../../data/assets.json';

const enemies = parseEnemies(enemiesJson);
const arrest = parseArrest(arrestJson);
const assets = parseAssets(assetsJson);

describe('enemies.json', () => {
  it('every type uses a known model; responders exist', () => {
    for (const t of Object.values(enemies.types)) {
      expect(assets.models[t.model], `${t.id} model ${t.model}`).toBeDefined();
      if (t.responder) expect(enemies.types[t.responder]).toBeDefined();
    }
  });

  it('chase is slower than Santa’s run (escape is possible) and faster than his walk', () => {
    const player = JSON.parse(readFileSync(resolve(__dirname, '../../data/player.json'), 'utf8')) as { walkSpeed: number; runSpeed: number };
    for (const t of Object.values(enemies.types).filter((x) => x.kind === 'chaser')) {
      expect(t.speed.chase).toBeLessThan(player.runSpeed);
      expect(t.speed.chase).toBeGreaterThan(player.walkSpeed);
    }
  });

  it('rejects bad data with a readable path', () => {
    const bad = structuredClone(enemiesJson) as { types: { tax_agent: { kind: string } } };
    bad.types.tax_agent.kind = 'ninja';
    expect(() => parseEnemies(bad)).toThrow(/types\.tax_agent\.kind/);
  });
});

describe('arrestCharges.json', () => {
  it('has 5 charges for every type that can appear on the report', () => {
    for (const id of ['tax_agent', 'youtuber_kid', 'camera_dad', 'resisting']) expect(arrest.types[id]?.charges).toHaveLength(5);
    for (const t of Object.values(enemies.types).filter((x) => x.arrests)) expect(arrest.types[t.id], t.id).toBeDefined();
  });

  it('picks a charge for the arresting type', () => {
    const c = chargeFor(arrest, 'camera_dad', () => 0);
    expect(c.charge).toBe(arrest.types.camera_dad!.charges[0]);
    expect(chargeFor(arrest, 'unknown', () => 0.99).charge).toBeTruthy();
  });

  it('formats the night clock from dawn progress', () => {
    expect(nightClock(0, 22, 6)).toBe('10:00 PM');
    expect(nightClock(0.5, 22, 6)).toBe('02:00 AM');
    expect(nightClock(1, 22, 6)).toBe('06:00 AM');
    expect(nightClock(0.25, 23, 1)).toBe('11:30 PM');
  });
});

describe('R1 enemy placement', () => {
  const l = loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../../data/regions/r1_village.json'), 'utf8')), 'r1');
  it('has 3 tax agents, 2 kids and 2 camera traps of known types', () => {
    const n = (t: string) => l.spawns.enemies.filter((e) => e.type === t).length;
    expect([n('tax_agent'), n('youtuber_kid'), n('camera_trap')]).toEqual([3, 2, 2]);
    for (const e of l.spawns.enemies) expect(enemies.types[e.type]).toBeDefined();
  });

  it('every patrol waypoint, door and edge spawn is reachable from Santa’s spawn', () => {
    const from = l.spawns.player;
    const pts = [...l.spawns.enemies.flatMap((e) => [e.tile, ...e.patrol, ...(e.door ? [e.door] : [])]), ...l.wanted.points];
    for (const p of pts) expect(findPath(l.grid, from, p).length, `tile ${p}`).toBeGreaterThan(0);
  });
});
