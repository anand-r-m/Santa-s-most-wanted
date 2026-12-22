/** The default house (cottage_medium): size, the route Santa must take, hiding spots, walls vs sight. */
import { describe, expect, it } from 'vitest';
import { parseRoom } from './roomTemplate';
import { planRoom } from './roomPlan';
import { findPath } from './pathfinding';
import { lineOfSight } from './sight';
import cottage from '../data/rooms/cottage_medium.json';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import { INTERIOR } from '../systems/interiorData';

const T = parseRoom(cottage, 'cottage_medium.json');
const OLD_FLOOR_TILES = 104; // the M5 cottage: 13 × 8
const floorTiles = T.tiles.join('').split('').filter((c) => !T.legend[c]!.wall).length;
const tile = (p: { x: number; z: number }): [number, number] => [Math.floor(p.x), Math.floor(p.z)];

describe('cottage_medium', () => {
  it('has about 1.8× the old floor area', () => {
    expect(floorTiles / OLD_FLOOR_TILES).toBeGreaterThan(1.7);
    expect(floorTiles / OLD_FLOOR_TILES).toBeLessThan(2.1);
  });

  it('is the default room and every R1 house uses it', () => {
    expect(INTERIOR.defaultRoom).toBe(T.id);
  });

  it('Santa must cross the house: fireplace → bedside letter → tree is a long trip, reachable in every plan', () => {
    for (let i = 0; i < 20; i++) {
      const p = planRoom(T, `seed${i}`);
      const g = p.grid;
      const letterTile = tile(p.letter);
      const near = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]): [number, number] => [letterTile[0] + dx, letterTile[1] + dz]).filter(([x, z]) => !g.isSolid(x, z));
      const best = near.map((n) => findPath(g, T.spawn, n)).filter((r) => r.length > 0).sort((a, b) => a.length - b.length)[0];
      expect(best, 'a free tile next to the letter table is reachable').toBeDefined();
      const toTree = findPath(g, near[0]!, T.tree.drop);
      expect(toTree.length).toBeGreaterThan(0);
      const len = (path: [number, number][]) => path.reduce((s, q, k) => (k ? s + Math.hypot(q[0] - path[k - 1]![0], q[1] - path[k - 1]![1]) : s), 0);
      expect(len(best!)).toBeGreaterThan(20);
      expect(len(findPath(g, T.tree.drop, T.spawn))).toBeGreaterThanOrEqual(5);
    }
  });

  it('the tree is on the far side of the living room from the fireplace', () => {
    const d = Math.hypot(T.tree.tile[0] - T.fireplace.tile[0], T.tree.tile[1] - T.fireplace.tile[1]);
    expect(d).toBeGreaterThanOrEqual(5);
  });

  it('has 3–4+ hiding spots incl. the tree, couch, wardrobe and a table; all block sight', () => {
    const p = planRoom(T, 'r1_village:h1');
    const ids = p.hides.map((h) => h.id);
    expect(p.hides.length).toBeGreaterThanOrEqual(4);
    for (const id of ['tree', 'sofa', 'wardrobe', 'kitchen_table']) expect(ids).toContain(id);
    for (const h of p.hides) {
      const cx = Math.floor((h.x0 + h.x1) / 2), cz = Math.floor((h.z0 + h.z1) / 2);
      expect(p.grid.isOpaque(cx, cz), `${h.id} blocks sight`).toBe(true);
    }
  });

  it('walls block sight everywhere (they are opaque at any render height); doorways do not', () => {
    const g = planRoom(T, 'r1_village:h1').grid;
    T.tiles.forEach((row, z) => [...row].forEach((ch, x) => T.legend[ch]!.wall && expect(g.isOpaque(x, z)).toBe(true)));
    // Across the living/bedroom wall, and across the hall partition away from the doorways.
    expect(lineOfSight(g, 8.5, 5.5, 12.5, 5.5)).toBe(false);
    expect(lineOfSight(g, 3.5, 6.5, 3.5, 9.5)).toBe(false);
    expect(lineOfSight(g, 17.5, 6.5, 17.5, 9.5)).toBe(false);
    // Through the living-room doorway (x5-6) the hall is visible.
    expect(lineOfSight(g, 5.5, 6.5, 5.5, 9.5)).toBe(true);
    // The couch hides someone behind it from the fireplace side.
    expect(lineOfSight(g, 3.5, 3.5, 3.5, 6.5)).toBe(false);
  });

  it('the parent starts far from the fireplace and patrols a loop between hallway and living room', () => {
    const p = planRoom(T, 'r1_village:h1');
    const start = p.patrol[0]!;
    const fire = { x: T.fireplace.tile[0] + 1, z: T.fireplace.tile[1] };
    expect(Math.hypot(start.x - fire.x, start.z - fire.z)).toBeGreaterThan(10);
    expect(p.patrol.some((q) => q.z >= 9)).toBe(true); // hallway
    expect(p.patrol.some((q) => q.x < 10 && q.z < 8)).toBe(true); // living room
    expect(p.patrol.every((q) => q.x < 11 || q.z >= 8)).toBe(true); // never the bedroom
  });

  it('toys sit on the way to the bed', () => {
    for (let i = 0; i < 10; i++) {
      const p = planRoom(T, `seed${i}`);
      expect(p.toys.filter((t) => t.x > 11 && t.z < 8).length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('tuning defaults (playtest round 2)', () => {
  it('parent: 3 m / 60° cone, 2–3 s pauses; kid: hearing 1.8, steps 0.015 / 0.045, toy 0.35, decay 0.05 after 2 s', () => {
    const par = ENEMIES.types.parent!;
    expect(par.vision.range).toBe(3);
    expect(par.vision.angleDeg).toBe(60);
    expect(par.timing.waitSeconds).toBeGreaterThanOrEqual(2);
    expect(par.timing.waitSeconds).toBeLessThanOrEqual(3);
    const W = INTERIOR.wake;
    expect(W.hearing).toBe(1.8);
    expect(W.amounts.walk).toBe(0.015);
    expect(W.amounts.run).toBe(0.045);
    expect(W.amounts.toy).toBe(0.35);
    expect(W.decayPerSecond).toBe(0.05);
    expect(W.decayDelaySeconds).toBe(2);
  });

  it('lighting: fire ≈ a third of the old 9, neutral-warm lamp, flicker ±5%', () => {
    const L = INTERIOR.lights;
    expect(L.fire.intensity).toBeLessThanOrEqual(3);
    expect(L.fire.distance).toBeLessThan(10);
    expect(L.fire.flicker).toBeLessThanOrEqual(0.05);
    const lamp = parseInt(L.lamp.color.slice(1), 16);
    const [r, g, b] = [(lamp >> 16) & 255, (lamp >> 8) & 255, lamp & 255];
    expect(g / r).toBeGreaterThan(0.8); // not saturated orange
    expect(b).toBeGreaterThan(120);
  });
});
