import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { loadLevel, type Level } from '../world/levelLoader';
import { findPath } from '../world/pathfinding';
import { angleDiff, raycast } from '../world/sight';
import { createSearchlight, searchlightAngleRad, stepSearchlight } from '../systems/searchlight';
import { SearchlightMount } from './searchlightMount';

const dir = resolve(__dirname, '../data/regions');
const read = (f: string) => JSON.parse(readFileSync(resolve(dir, f), 'utf8'));
const levels: Level[] = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => loadLevel(read(f), f));
const lights = levels.flatMap((level) => level.searchlights.map((def) => ({ level, def, name: `${level.id}/${def.id}` })));

describe('searchlights', () => {
  it('has lights to check in R2 and R4', () => {
    expect(new Set(lights.map((l) => l.level.id))).toEqual(new Set(['r2_city', 'r4_pole']));
  });

  it.each(lights)('$name: the beam starts at the lamp model, on a solid see-through tile', ({ level, def }) => {
    const s = createSearchlight(def);
    const mount = new SearchlightMount(s.watcher.pose.x, s.watcher.pose.z, s.def.angleDeg);
    expect([mount.root.position.x, mount.root.position.z]).toEqual([def.tile[0] + 0.5, def.tile[1] + 0.5]);
    mount.update(s.facing, new THREE.Color());
    expect(mount.head.rotation.y).toBe(s.facing);
    const origin = mount.head.getObjectByName('shaft')!.getWorldPosition(new THREE.Vector3());
    expect(origin.x).toBeCloseTo(s.watcher.pose.x);
    expect(origin.z).toBeCloseTo(s.watcher.pose.z);
    expect(level.grid.isSolid(...def.tile)).toBe(true);
    expect(level.grid.isOpaque(...def.tile)).toBe(false);
    mount.dispose();
  });

  it.each(lights)('$name: turns smoothly, with uneven frames and freezes', ({ def }) => {
    const s = createSearchlight(def);
    let last = s.facing, lastSpeed: number | null = null;
    for (let i = 0; i < 3000; i++) {
      const dt = [1 / 60, 1 / 144, 1 / 30, 1 / 60][i % 4]!;
      stepSearchlight(s, dt, i / 60, i % 700 > 500, 8);
      const speed = angleDiff(s.facing, last) / dt;
      expect(Math.abs(speed)).toBeLessThan(2); // rad/s
      if (lastSpeed !== null) expect(Math.abs(speed - lastSpeed)).toBeLessThan(0.2);
      last = s.facing;
      lastSpeed = speed;
    }
  });

  it.each(lights)('$name: the cone is never clipped away at any sweep angle', ({ level, def }) => {
    const half = (def.angleDeg * Math.PI) / 360;
    const x = def.tile[0] + 0.5, z = def.tile[1] + 0.5;
    for (let i = 0; i <= 200; i++) {
      const facing = searchlightAngleRad(def, i / 200 / def.speedHz);
      for (let k = 0; k <= 22; k++) {
        const a = facing - half + (2 * half * k) / 22;
        expect(raycast(level.grid, x, z, Math.sin(a), Math.cos(a), def.range)).toBeGreaterThan(1.5);
      }
    }
  });

  it('R4: the lamps leave all five elves and the yard reachable, and stand off every spawn route', () => {
    const raw = read('r4_pole.json');
    const l = loadLevel(raw, 'r4_pole.json');
    for (const t of [...l.elves.map((e) => e.tile), l.bossGate!.tile, l.bossGate!.yardTile]) {
      expect(findPath(l.grid, l.spawns.player, t, 20000).length, `${t}`).toBeGreaterThan(0);
    }
    for (const { tile: [x, z] } of l.searchlights) {
      expect(l.elves.some((e) => e.tile[0] === x && e.tile[1] === z)).toBe(false);
      for (const e of raw.spawns.enemies as { patrol: [number, number][] }[]) {
        e.patrol.forEach((a, i) => {
          const b = e.patrol[(i + 1) % e.patrol.length]!;
          const onLeg = x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0]) && z >= Math.min(a[1], b[1]) && z <= Math.max(a[1], b[1]);
          expect(onLeg).toBe(false);
        });
      }
    }
  });

  it('rejects unknown searchlight keys and occupied or missing tiles', () => {
    const raw = read('r4_pole.json');
    const bad = (patch: object) => () => loadLevel({ ...raw, searchlights: [{ ...raw.searchlights[0], ...patch }] }, 'r4_pole.json');
    expect(bad({ speedDeg: 32 })).toThrow(/speedDeg/);
    expect(bad({ tile: [99, 99] })).toThrow(/outside/);
    expect(bad({ tile: [0, 0] })).toThrow(/occupied/);
  });
});
