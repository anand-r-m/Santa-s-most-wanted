import { describe, expect, it } from 'vitest';
import { InteriorZoom } from './interiorZoom';
import { INTERIOR } from './interiorData';

const C = INTERIOR.camera;
const run = (z: InteriorZoom, seconds: number, input = { moved: false, peek: false }, follow = 1.25, whole = 0.7) => {
  for (let t = 0; t < seconds; t += 1 / 60) z.update(1 / 60, follow, whole, input);
};

describe('interior zoom', () => {
  it('uses the exterior follow zoom by default (same scale as exterior gameplay)', () => {
    expect(C.zoom).toBe(1.25);
  });

  it('starts on the whole house, holds it for the intro, then zooms in to Santa', () => {
    const z = new InteriorZoom(C, 0.7);
    run(z, C.introSeconds * 0.8);
    expect(z.mode).toBe('intro');
    expect(z.centred).toBe(true);
    expect(z.zoom).toBeCloseTo(0.7, 1);
    run(z, C.introSeconds * 0.4 + 2);
    expect(z.mode).toBe('follow');
    expect(z.centred).toBe(false);
    expect(z.zoom).toBeCloseTo(1.25, 2);
  });

  it('moving or tapping skips the intro', () => {
    const z = new InteriorZoom(C, 0.7);
    run(z, 0.2);
    expect(z.mode).toBe('intro');
    run(z, 0.05, { moved: true, peek: false });
    expect(z.mode).toBe('follow');
  });

  it('peek zooms out while held and returns on release (also after the intro was skipped)', () => {
    const z = new InteriorZoom(C, 1.25);
    run(z, C.introSeconds + 4);
    expect(z.zoom).toBeCloseTo(1.25, 2);
    run(z, 2, { moved: false, peek: true });
    expect(z.mode).toBe('peek');
    expect(z.zoom).toBeCloseTo(0.7, 2);
    run(z, 4);
    expect(z.mode).toBe('follow');
    expect(z.zoom).toBeCloseTo(1.25, 2);
  });

  it('never zooms in past the follow zoom when the whole house is already closer', () => {
    const z = new InteriorZoom(C, 1);
    run(z, 3, { moved: false, peek: true }, 1.25, 2);
    expect(z.zoom).toBeLessThanOrEqual(1.25 + 1e-6);
  });
});
