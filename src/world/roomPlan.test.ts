import { describe, expect, it } from 'vitest';
import { parseRoom, wallKind, type RoomTemplate } from './roomTemplate';
import { pickTemplate, planRoom } from './roomPlan';
import { findPath } from './pathfinding';
import { hashString, mulberry32, seededRng } from '../core/rng';
import { parseAssets } from '../core/assets/parse';
import cottage from '../data/rooms/cottage_medium.json';
import assetsJson from '../data/assets.json';

const T = parseRoom(cottage, 'cottage_medium.json');
const tile = (p: { x: number; z: number }): [number, number] => [Math.floor(p.x), Math.floor(p.z)];

describe('seeded rng', () => {
  it('same seed → same sequence; different seeds differ', () => {
    const a = seededRng('r1:h1'), b = seededRng('r1:h1'), c = seededRng('r1:h3');
    const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(hashString('x')).toBe(hashString('x'));
    const r = mulberry32(1);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('room template: cottage_medium', () => {
  it('parses; camera-facing walls are the +x / +z edges', () => {
    expect(T.w).toBe(21);
    expect(T.h).toBe(13);
    expect(wallKind(T, 20, 5)).toBe('front');
    expect(wallKind(T, 5, 12)).toBe('front');
    expect(wallKind(T, 0, 5)).toBe('back');
    expect(wallKind(T, 5, 0)).toBe('back');
    expect(wallKind(T, 10, 3)).toBe('inner');
    expect(wallKind(T, 3, 8)).toBe('inner');
  });

  it('every model it names exists in assets.json', () => {
    const models = parseAssets(assetsJson).models;
    const ids = [T.fireplace.model, T.tree.model, T.bed.model, ...T.toys.models, ...T.slots.flatMap((s) => s.options.flatMap((o) => (o.model ? [o.model] : [])))];
    expect(ids.filter((id) => !models[id])).toEqual([]);
  });

  it('rejects a patrol point inside a wall', () => {
    const bad = structuredClone(cottage) as unknown as { patrols: number[][][] };
    bad.patrols[0]![0] = [0, 0];
    expect(() => parseRoom(bad, 'bad.json')).toThrow(/patrols\[0\]\[0\].*blocked/);
  });
});

describe('seeded variation', () => {
  it('the same house gets the same interior every visit', () => {
    const a = planRoom(T, 'r1_village:h1'), b = planRoom(T, 'r1_village:h1');
    expect(a.furniture).toEqual(b.furniture);
    expect(a.toys).toEqual(b.toys);
    expect(a.patrol).toEqual(b.patrol);
    expect(a.cookies).toEqual(b.cookies);
  });

  it('different houses vary (furniture, toys or patrol)', () => {
    const sig = (seed: string) => {
      const p = planRoom(T, seed);
      return JSON.stringify([p.furniture.map((f) => f.model), p.toys.map((t) => [t.model, Math.floor(t.x), Math.floor(t.z)]), p.patrol]);
    };
    const sigs = new Set(['h1', 'h3', 'h4', 'h5', 'h8', 'h9'].map((h) => sig(`r1_village:${h}`)));
    expect(sigs.size).toBeGreaterThan(3);
  });

  it('toy count stays in range, toys sit on distinct spots, cookies are on the table', () => {
    for (let i = 0; i < 30; i++) {
      const p = planRoom(T, `seed${i}`);
      const extra = p.toys.length - T.toys.always.length;
      expect(extra).toBeGreaterThanOrEqual(T.toys.count[0]);
      expect(extra).toBeLessThanOrEqual(T.toys.count[1]);
      expect(new Set(p.toys.map((t) => `${Math.floor(t.x)},${Math.floor(t.z)}`)).size).toBe(p.toys.length);
      expect(p.cookies).not.toBeNull();
      expect(p.cookies!.y).toBeGreaterThan(0);
    }
  });

  it('every plan is playable: spawn reaches the tree, the patrol loop, the kid search point and the cookies', () => {
    for (let i = 0; i < 30; i++) {
      const p = planRoom(T, `seed${i}`);
      const g = p.grid;
      const from = T.spawn;
      expect(findPath(g, from, T.tree.drop).length).toBeGreaterThan(0);
      expect(findPath(g, from, T.kidSearch).length).toBeGreaterThan(0);
      for (const pt of p.patrol) expect(findPath(g, from, tile(pt)).length).toBeGreaterThan(0);
      for (const t of p.toys) expect(g.isSolid(Math.floor(t.x), Math.floor(t.z))).toBe(false);
      const c = p.cookies!;
      const ct = tile(c);
      const nb = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]): [number, number] => [ct[0] + dx, ct[1] + dz]).filter(([x, z]) => !g.isSolid(x, z));
      expect(nb.some((n) => findPath(g, from, n).length > 0)).toBe(true);
    }
  });

  it('pickTemplate: the house names its room, otherwise a seeded pick', () => {
    const rooms: Record<string, RoomTemplate> = { cottage_medium: T, other: { ...T, id: 'other' } };
    expect(pickTemplate(rooms, 'other', 's', 'cottage_medium').id).toBe('other');
    const picks = new Set(Array.from({ length: 20 }, (_, i) => pickTemplate(rooms, undefined, `h${i}`, 'cottage_medium').id));
    expect(picks.size).toBe(2);
    expect(pickTemplate(rooms, undefined, 'h1', 'cottage_medium').id).toBe(pickTemplate(rooms, undefined, 'h1', 'cottage_medium').id);
    expect(() => pickTemplate(rooms, 'nope', 's', 'cottage_medium')).toThrow(/Unknown room template/);
  });
});
