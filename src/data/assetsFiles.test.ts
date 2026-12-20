import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseAssets } from '../core/assets/parse';
import assetsJson from './assets.json';

// Only checks that referenced files exist (never reads them).
describe('assets.json file references', () => {
  const data = parseAssets(assetsJson);
  const root = resolve(__dirname, '../../public/assets');
  it('every model src exists', () => {
    const missing = Object.entries(data.models).filter(([, d]) => d.src && !existsSync(resolve(root, d.src))).map(([id]) => id);
    expect(missing).toEqual([]);
  });
  it('every audio and vfx src exists', () => {
    const missing = [...Object.values(data.audio), ...Object.values(data.vfx)].filter((d) => !existsSync(resolve(root, d.src))).map((d) => d.src);
    expect(missing).toEqual([]);
  });
});
