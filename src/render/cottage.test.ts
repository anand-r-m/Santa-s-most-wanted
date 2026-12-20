import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AssetRegistry } from '../core/assets/registry';
import { parseAssets } from '../core/assets/parse';
import { buildCottage } from './cottage';
import { COTTAGES, cottageAssetIds } from '../world/cottages';
import { cottageFootprint, parseCottages } from '../world/cottageConfig';
import assetsJson from '../data/assets.json';
import cottagesJson from '../data/cottages.json';

const assets = new AssetRegistry(parseAssets(assetsJson), {}, null);

describe('cottages', () => {
  it('every variant references only assets that exist', () => {
    const ids = cottageAssetIds({ houses: Object.keys(COTTAGES.variants).map((c) => ({ cottage: c })) as never });
    for (const id of ids) expect(parseAssets(assetsJson).models[id], id).toBeDefined();
  });

  for (const [id, c] of Object.entries(COTTAGES.variants)) {
    it(`${id}: one merged mesh, windows panes, a footprint-sized body`, () => {
      const b = buildCottage(assets, COTTAGES, c);
      const meshes: THREE.Mesh[] = [];
      b.root.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).name === 'cottage-merged' && meshes.push(o as THREE.Mesh));
      expect(meshes).toHaveLength(1);
      expect(b.panes.length).toBe([...c.front, c.left, c.right].filter((p) => p.startsWith('window')).length);
      expect(b.bulbs.length > 0).toBe(c.lights !== null);
      expect(b.top).toBeGreaterThan(0);
    });
  }

  it('footprints swap when rotated a quarter turn and reject unknown pieces', () => {
    const c = COTTAGES.variants.lodge_blue!;
    expect(cottageFootprint(c, 0)).toEqual([6, 3]);
    expect(cottageFootprint(c, 90)).toEqual([3, 6]);
    const bad = { ...cottagesJson, variants: { x: { ...cottagesJson.variants.cabin_red, front: ['window_a', 'chair'] } } };
    expect(() => parseCottages(bad)).toThrow(/unknown piece/);
  });
});
