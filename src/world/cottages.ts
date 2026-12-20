import json from '../data/cottages.json';
import { parseCottages, PIECES, ROOF, GABLE, CORNER, FENCE, WREATH, LANTERN } from './cottageConfig';
import type { Level } from './levelLoader';

/** The parsed data/cottages.json. */
export const COTTAGES = parseCottages(json);

/** Every asset id the level's cottages need (for preloading). */
export function cottageAssetIds(level: Pick<Level, 'houses'>): string[] {
  const ids = new Set<string>();
  for (const h of level.houses) {
    if (!h.cottage) continue;
    const c = COTTAGES.variants[h.cottage];
    if (!c) continue;
    [...c.front, ...c.back, c.left, c.right].forEach((p) => ids.add(PIECES[p]!));
    [ROOF[c.roof], GABLE, CORNER].forEach((i) => ids.add(i));
    if (c.porch) ids.add(FENCE);
    if (c.wreath) ids.add(WREATH);
    if (c.lantern) ids.add(LANTERN);
  }
  return [...ids];
}
