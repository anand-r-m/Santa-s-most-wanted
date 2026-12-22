import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AssetRegistry } from '../../core/assets/registry';
import { parseAssets } from '../../core/assets/parse';
import type { BeatSet } from '../../scenes/cinematic/CinematicScene';
import { ENDING, INTRO } from '../../systems/frontEnd';
import { poseAt } from '../../systems/cinematic';
import assetsJson from '../../data/assets.json';
import { buildNewsSet } from './newsSet';
import { buildPosterSet } from './posterSet';
import { buildCabinSets } from './cabinSet';
import { buildWorkshopSet } from './workshopSet';
import { buildSleighSet } from './sleighSet';
import { buildDoorstepSet } from './doorstepSet';

// Headless smoke test: art falls back to boxes, canvas textures to null. Every set must build, run its whole beat and keep the camera finite.
const hooks = { kick: () => {} };

function run(set: BeatSet, seconds: number, beat: { shots: unknown[] } | null): void {
  set.enter?.();
  const dt = 1 / 30;
  for (let t = 0; t <= seconds; t += dt) {
    set.update(t, t / seconds, dt, t);
    const pose = set.camera?.(t, t / seconds);
    if (pose) for (const n of [...pose.pos, ...pose.look]) expect(Number.isFinite(n)).toBe(true);
  }
  void beat;
  set.dispose?.();
}

// The cabin's chimney smoke paints a gradient on a canvas: give it a do-nothing 2D context.
const noop2d = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
const g = globalThis as unknown as { document?: unknown };
const hadDocument = 'document' in g;

describe('cinematic sets (headless)', () => {
  beforeAll(() => {
    if (!hadDocument) g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => noop2d }) };
  });
  afterAll(() => {
    if (!hadDocument) delete g.document;
  });

  it('intro sets build and animate through their beats', () => {
    const assets = new AssetRegistry(parseAssets(assetsJson), {}, null);
    const [reading, leaving] = buildCabinSets(assets, INTRO, hooks);
    const sets = [buildNewsSet(assets, INTRO), buildPosterSet(assets, INTRO, hooks, 50), reading, leaving];
    sets.forEach((s, i) => run(s, INTRO.beats[i]!.seconds, null));
    expect(assets.warnings.filter((w) => w.startsWith('Unknown asset'))).toEqual([]);
  });

  it('ending sets build and animate through their beats', () => {
    const assets = new AssetRegistry(parseAssets(assetsJson), {}, null);
    const sets = [buildWorkshopSet(assets, ENDING), buildSleighSet(assets, ENDING, ENDING.beats[1]!.seconds), buildDoorstepSet(assets, ENDING, hooks, 50)];
    sets.forEach((s, i) => run(s, ENDING.beats[i]!.seconds, null));
    expect(assets.warnings.filter((w) => w.startsWith('Unknown asset'))).toEqual([]);
  });

  it('beats with data shots have finite poses; the sleigh beat is scripted', () => {
    for (const cfg of [INTRO, ENDING]) {
      cfg.beats.forEach((b) => {
        if (b.shots.length === 0) return;
        for (let t = 0; t <= b.seconds; t += 0.25) {
          const p = poseAt(b, t)!;
          for (const n of [...p.pos, ...p.look, p.fov]) expect(Number.isFinite(n)).toBe(true);
        }
      });
    }
    expect(ENDING.beats[1]!.shots).toHaveLength(0);
  });
});
