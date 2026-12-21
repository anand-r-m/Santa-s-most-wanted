import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel } from './levelLoader';
import { cottageAssetIds } from './cottages';
import { parseAssets } from '../core/assets/parse';
import { parseLighting } from '../render/lighting';
import assetsJson from '../data/assets.json';
import lightingJson from '../data/lighting.json';

const dir = resolve(__dirname, '../data/regions');
const assets = parseAssets(assetsJson);
const lighting = parseLighting(lightingJson);

describe('shipped levels', () => {
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    it(`${f} loads and references only known ids`, () => {
      const l = loadLevel(JSON.parse(readFileSync(resolve(dir, f), 'utf8')), f);
      expect(lighting[l.lighting], `lighting ${l.lighting}`).toBeDefined();
      const ids = [
        ...Object.values(l.legend).flatMap((e) => (e.model ? [e.model] : [])),
        ...l.houses.filter((h) => h.model).map((h) => h.model),
        ...cottageAssetIds(l),
        ...l.props.map((p) => p.model),
        ...Object.values(l.chimneyModels ?? {}),
      ];
      const missing = ids.filter((id) => !assets.models[id]);
      expect(missing).toEqual([]);
      expect(l.northPole || l.houses.some((h) => h.target)).toBe(true);
    });
  }
});
