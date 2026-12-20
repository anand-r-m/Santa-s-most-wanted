/** Region-1 data checks (M9): houses, chimneys, templates, reachability, enemy counts, a sneaky route, balance. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { loadLevel } from './levelLoader';
import { buildLevel } from './levelBuilder';
import { AssetRegistry } from '../core/assets/registry';
import { parseAssets } from '../core/assets/parse';
import { FACTORIES } from '../render/procedural';
import assetsJson from '../data/assets.json';
import { findPath } from './pathfinding';
import { lineOfSight } from './sight';
import { cottageFootprint } from './cottageConfig';
import { COTTAGES } from './cottages';
import { approachTiles, estimateRoute, parseBalance, walkTo } from '../systems/routeEstimate';
import { ROOMS } from '../scenes/interior/rooms';
import { INTERIOR } from '../systems/interiorData';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import playerJson from '../data/player.json';
import deliveryJson from '../data/delivery.json';
import balanceJson from '../data/balance.json';

const level = loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../data/regions/r1_village.json'), 'utf8')), 'r1_village.json');
const RANGE = (deliveryJson as { interact: { range: number } }).interact.range;
const targets = level.houses.filter((h) => h.target);
const [sx, sz] = level.spawns.player;

describe('R1 houses', () => {
  it('every house is a known cottage whose footprint matches its variant', () => {
    for (const h of level.houses) {
      const c = COTTAGES.variants[h.cottage ?? ''];
      expect(c, `${h.id} cottage`).toBeDefined();
      expect(h.size, `${h.id} size`).toEqual(cottageFootprint(c!, h.rotY));
    }
  });

  it('has 5 targets: no lock near the spawn, riddle locks on the far ones; the first is easy', () => {
    expect(targets).toHaveLength(5);
    const dist = (id: string) => walkTo(level, [sx, sz], id, RANGE).length;
    const sorted = [...targets].sort((a, b) => dist(a.id) - dist(b.id));
    expect(sorted[0]!.easy).toBe(true);
    expect(sorted[0]!.lock).toBe('none');
    expect(sorted[1]!.lock).toBe('none');
    expect(sorted.slice(2).every((h) => h.lock === 'riddle')).toBe(true);
    expect(targets.filter((h) => !h.easy && h.lock === 'none')).toHaveLength(1);
  });

  for (const h of targets) {
    it(`${h.id}: chimney inside the footprint, a reachable approach tile, a valid room template`, () => {
      expect(h.chimney[0]).toBeGreaterThanOrEqual(0);
      expect(h.chimney[0]).toBeLessThan(h.size[0]);
      expect(h.chimney[1]).toBeLessThan(h.size[1]);
      const w = walkTo(level, [sx, sz], h.id, RANGE);
      expect(w.at, 'approach tile reachable from the spawn').not.toBeNull();
      expect(approachTiles(level, h.id, RANGE).length).toBeGreaterThan(0);
      expect(h.room, `${h.id} names a template`).toBeDefined();
      expect(ROOMS[h.room!], `template ${h.room}`).toBeDefined();
    });
  }
});

describe('R1 enemies', () => {
  const count = (t: string) => level.spawns.enemies.filter((e) => e.type === t).length;
  it('3 tax agents, 2 YouTuber kids, 2 camera traps', () => {
    expect(count('tax_agent')).toBe(3);
    expect(count('youtuber_kid')).toBe(2);
    expect(count('camera_trap')).toBe(2);
  });

  it('every patrol point is reachable from the spawn (nobody is boxed in)', () => {
    for (const e of level.spawns.enemies) for (const p of [e.tile, ...e.patrol]) expect(findPath(level.grid, [sx, sz], p, 20000).length, `${e.type} ${p}`).toBeGreaterThan(0);
  });

  it('a sneaky route exists to every target: some approach tile outside every static (kid / camera) cone', () => {
    const statics = level.spawns.enemies.filter((e) => e.type !== 'tax_agent');
    const inCone = (t: [number, number]) =>
      statics.some((e) => {
        const ty = ENEMIES.types[e.type]!;
        const cx = t[0] + 0.5, cz = t[1] + 0.5, ex = e.tile[0] + 0.5, ez = e.tile[1] + 0.5;
        const d = Math.hypot(cx - ex, cz - ez);
        if (d > ty.vision.range) return false;
        const ang = Math.atan2(cx - ex, cz - ez) * (180 / Math.PI);
        const off = Math.abs(((ang - e.facing + 540) % 360) - 180);
        return off <= ty.vision.angleDeg / 2 && lineOfSight(level.grid, ex, ez, cx, cz);
      });
    for (const h of targets) {
      const free = approachTiles(level, h.id, RANGE).filter((t) => !inCone(t) && findPath(level.grid, [sx, sz], t, 20000).length > 0);
      expect(free.length, `${h.id} has an approach out of every static cone`).toBeGreaterThan(0);
    }
  });
});

describe('R1 balance', () => {
  const B = parseBalance(balanceJson);
  const est = estimateRoute({ level, rooms: ROOMS, interior: INTERIOR, balance: B, runSpeed: playerJson.runSpeed, walkSpeed: playerJson.walkSpeed, interactRange: RANGE });
  it('prints the estimated route', () => {
    const m = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    console.log(`R1 route estimate: ${m(est.seconds)} of ${m(level.dawnSeconds)} (${(est.fraction * 100).toFixed(0)}%)\n` + est.legs.map((l) => `  ${l.id}: walk ${l.walk.toFixed(0)}s + inside ${l.interior.toFixed(0)}s`).join('\n'));
    expect(est.order).toHaveLength(5);
  });
  it('a careful first-time player finishes 5 deliveries in about 5 of the 6 minutes', () => {
    expect(level.dawnSeconds).toBe(360);
    expect(est.fraction).toBeGreaterThanOrEqual(B.targetFraction[0]);
    expect(est.fraction).toBeLessThanOrEqual(B.targetFraction[1]);
  });
});

describe('R1 performance budget (draw-call proxy)', () => {
  it('decoration is instanced / merged: few individual objects, a handful of meshes per cottage', () => {
    const assets = new AssetRegistry(parseAssets(assetsJson), FACTORIES, null);
    const built = buildLevel(level, assets);
    let meshes = 0, drawCalls = 0;
    built.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) { meshes++; drawCalls++; }
    });
    console.log(`R1 build: ${built.stats.instancedMeshes} instanced meshes (${built.stats.instances} instances), ${built.stats.objects} individual objects, ~${drawCalls} draw calls from ${meshes} meshes`);
    expect(built.stats.objects).toBeLessThan(45);
    expect(drawCalls).toBeLessThan(260);
  });
});
