/** data/regions.json: the route. Regions without a level are "coming soon" and can't be entered. Pure. */
import { V, type Json } from '../data/validate';
import regionsJson from '../data/regions.json';

export interface RegionDef {
  id: string;
  name: string;
  blurb: string;
  /** Emoji on the Levels panel card. */
  icon: string;
  /** data/regions/<level>.json, or null for an unbuilt region. */
  level: string | null;
  order: number;
  /** Ability id unlocked on completion. */
  unlocks: string | null;
  available: boolean;
  gifts: number | null;
  /** Pin position on the 1280×720 map. */
  map: [number, number];
}

export function parseRegions(raw: Json, file = 'regions.json'): RegionDef[] {
  const v = new V(file);
  const list = v.arr(v.obj(raw, '$').regions, 'regions').map((r, i): RegionDef => {
    const p = `regions[${i}]`;
    const o = v.obj(r, p);
    const level = o.level === null ? null : v.str(o.level, `${p}.level`);
    const available = v.bool(o.available, `${p}.available`);
    if (available && !level) v.fail(`${p}.available`, 'an available region needs a level');
    return {
      id: v.str(o.id, `${p}.id`), name: v.str(o.name, `${p}.name`), blurb: v.str(o.blurb, `${p}.blurb`), icon: v.optStr(o.icon, `${p}.icon`) ?? '🎁', level, order: v.num(o.order, `${p}.order`, 1),
      unlocks: o.unlocks === null ? null : v.str(o.unlocks, `${p}.unlocks`), available,
      gifts: o.gifts === undefined || o.gifts === null ? null : v.num(o.gifts, `${p}.gifts`, 1), map: v.vec2(o.map, `${p}.map`),
    };
  });
  if (list.length === 0) v.fail('regions', 'is empty');
  if (new Set(list.map((r) => r.id)).size !== list.length) v.fail('regions', 'duplicate id');
  if (new Set(list.map((r) => r.order)).size !== list.length) v.fail('regions', 'duplicate order');
  return list.sort((a, b) => a.order - b.order);
}

export const REGIONS = parseRegions(regionsJson);

export function regionById(id: string, list: RegionDef[] = REGIONS): RegionDef | undefined {
  return list.find((r) => r.id === id);
}

/** Every earlier region (lower order) is completed. */
export function isUnlocked(r: RegionDef, completed: ReadonlySet<string>, list: RegionDef[] = REGIONS): boolean {
  return list.filter((q) => q.order < r.order).every((q) => completed.has(q.id));
}

/** Can Santa fly there? Built, and the route has reached it. */
export function isEnterable(r: RegionDef, completed: ReadonlySet<string>, list: RegionDef[] = REGIONS): boolean {
  return r.available && isUnlocked(r, completed, list);
}

/** The first enterable region that isn't completed yet ("next stop"), else null. */
export function nextRegion(completed: ReadonlySet<string>, list: RegionDef[] = REGIONS): RegionDef | null {
  return list.find((r) => !completed.has(r.id) && isEnterable(r, completed, list)) ?? null;
}

/** The whole route is done. Unbuilt regions block the ending until they exist. */
export function allCompleted(completed: ReadonlySet<string>, list: RegionDef[] = REGIONS): boolean {
  return list.every((r) => completed.has(r.id));
}

export type RegionStatus = 'completed' | 'next' | 'locked' | 'soon';

/** How the map draws a region. Unbuilt regions are always "soon", even when the route has reached them. */
export function regionStatus(r: RegionDef, completed: ReadonlySet<string>, list: RegionDef[] = REGIONS): RegionStatus {
  if (!r.available) return 'soon';
  if (completed.has(r.id)) return 'completed';
  return isUnlocked(r, completed, list) ? 'next' : 'locked';
}
