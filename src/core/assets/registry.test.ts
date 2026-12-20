import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AssetRegistry } from './registry';
import { parseAssets } from './parse';
import { FACTORIES } from '../../render/procedural';
import assetsJson from '../../data/assets.json';

const data = parseAssets({
  models: {
    glb: { src: 'x.glb', factory: 'f' },
    fac: { factory: 'f' },
    fb: { fallback: { shape: 'cone', color: '#ff0000', size: [1, 2, 1] } },
    bare: {},
    _comment: 'ignored',
  },
});

describe('AssetRegistry', () => {
  const factories = { f: () => new THREE.Group() };

  it('resolves src → factory → fallback', () => {
    const r = new AssetRegistry(data, factories, null);
    expect(r.resolve('glb')).toBe('factory'); // no loader: GLB unusable
    expect(r.resolve('fac')).toBe('factory');
    expect(r.resolve('fb')).toBe('fallback');
    expect(r.resolve('bare')).toBe('fallback');
    expect(r.resolve('nope')).toBe('missing');
    expect(r.ids()).not.toContain('_comment');
  });

  it('falls back when a GLB fails to load', async () => {
    const r = new AssetRegistry(data, factories, () => Promise.reject(new Error('404')));
    expect(r.resolve('glb')).toBe('glb');
    await r.preload();
    expect(r.resolve('glb')).toBe('factory');
    expect(r.warnings.length).toBe(1);
  });

  it('creates placeholders for unknown ids instead of throwing', () => {
    const r = new AssetRegistry(data, factories, null);
    const inst = r.create('nope');
    expect(inst.root).toBeInstanceOf(THREE.Object3D);
    expect(r.create('fb').root.children.length).toBe(1);
  });

  it('rejects bad anim names', () => {
    expect(() => parseAssets({ models: { a: { anims: { dance: 'x' } } } })).toThrow(/unknown anim name/);
  });

  it('shipped assets.json parses, and every factory/attach id exists', () => {
    const shipped = parseAssets(assetsJson);
    for (const [id, d] of Object.entries(shipped.models)) {
      if (d.factory) expect(FACTORIES[d.factory], `${id}.factory ${d.factory}`).toBeTypeOf('function');
      for (const a of d.attach) expect(FACTORIES[a.factory], `${id}.attach ${a.factory}`).toBeTypeOf('function');
      expect(d.src || d.factory || d.fallback, `${id} needs src, factory or fallback`).toBeTruthy();
    }
  });
});
