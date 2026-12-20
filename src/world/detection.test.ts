import { describe, expect, it } from 'vitest';
import { Grid } from './grid';
import { Awareness, DetectionSystem, hears, makeWatcher, visibility, type AwarenessConfig, type VisionConfig, type WatcherConfig } from './detection';

const vision: VisionConfig = { range: 8, angleDeg: 60, nearRadius: 1.5 };
const aw: AwarenessConfig = { buildPerSecond: 2, decayPerSecond: 0.5, edgeFactor: 0.4, farFactor: 0.3, nearFactor: 0.5, releaseAt: 0.3, noiseBump: 0.4 };
const cfg: WatcherConfig = { vision, awareness: aw, hearing: { radius: 2 } };
const open = new Grid(20, 20);
const pose = { x: 5.5, z: 2.5, facing: 0 }; // facing +z

describe('visibility', () => {
  it('sees a target straight ahead, not behind or outside the cone', () => {
    expect(visibility(open, vision, aw, pose, 5.5, 6.5)).toBeGreaterThan(0);
    expect(visibility(open, vision, aw, pose, 5.5, -3)).toBe(0); // behind, beyond near circle
    expect(visibility(open, vision, aw, pose, 12, 3)).toBe(0); // 90° to the side
    expect(visibility(open, vision, aw, pose, 5.5, 11)).toBe(0); // past range
  });

  it('is stronger when closer and when centred', () => {
    const near = visibility(open, vision, aw, pose, 5.5, 4.5);
    const far = visibility(open, vision, aw, pose, 5.5, 9.5);
    expect(near).toBeGreaterThan(far);
    const centre = visibility(open, vision, aw, pose, 5.5, 7.5);
    const edge = visibility(open, vision, aw, pose, 5.5 + Math.tan((28 * Math.PI) / 180) * 5, 7.5);
    expect(edge).toBeGreaterThan(0);
    expect(centre).toBeGreaterThan(edge);
  });

  it('the near circle notices someone right behind', () => {
    expect(visibility(open, vision, aw, pose, 5.5, 1.5)).toBeCloseTo(aw.nearFactor);
  });

  it('walls block, see-through solids do not', () => {
    const g = new Grid(20, 20);
    g.fillSolid(3, 5, 6, 1);
    g.fillOpaque(3, 5, 6, 1);
    expect(visibility(g, vision, aw, pose, 5.5, 7.5)).toBe(0);
    g.fillOpaque(3, 5, 6, 1, false); // a fence
    expect(visibility(g, vision, aw, pose, 5.5, 7.5)).toBeGreaterThan(0);
  });

  it('range / angle mods widen the cone', () => {
    expect(visibility(open, vision, aw, pose, 5.5, 11)).toBe(0);
    expect(visibility(open, vision, aw, pose, 5.5, 11, { range: 1.5, angle: 1, build: 1 })).toBeGreaterThan(0);
  });
});

describe('awareness', () => {
  it('builds while seen, spots at 1, decays after, latch releases at releaseAt', () => {
    const a = new Awareness(aw);
    for (let i = 0; i < 4; i++) a.update(0.1, 1);
    expect(a.value).toBeCloseTo(0.8);
    expect(a.spotted).toBe(false);
    a.update(0.1, 1);
    expect(a.value).toBe(1);
    expect(a.spotted).toBe(true);
    a.update(1, 0);
    expect(a.value).toBeCloseTo(0.5);
    expect(a.spotted).toBe(true);
    a.update(0.5, 0);
    expect(a.spotted).toBe(false);
    a.update(10, 0);
    expect(a.value).toBe(0);
  });

  it('builds slower at low visibility (cone edge / far)', () => {
    const fast = new Awareness(aw);
    const slow = new Awareness(aw);
    fast.update(0.2, 1);
    slow.update(0.2, 0.3);
    expect(slow.value).toBeLessThan(fast.value);
  });

  it('noise lifts awareness to noiseBump but never spots', () => {
    const a = new Awareness(aw);
    a.hear();
    expect(a.value).toBe(aw.noiseBump);
    expect(a.spotted).toBe(false);
  });
});

describe('DetectionSystem', () => {
  it('ticks at a fixed rate regardless of frame rate', () => {
    const d = new DetectionSystem(open, 10);
    d.add(makeWatcher(cfg, { ...pose }));
    for (let i = 0; i < 60; i++) d.update(1 / 60, { x: 0, z: 0, detectable: true });
    expect(d.ticks).toBe(10);
  });

  it('fills perception and spots a target in front', () => {
    const d = new DetectionSystem(open, 10);
    const w = d.add(makeWatcher(cfg, { ...pose }));
    for (let i = 0; i < 20; i++) d.tick(0.1, { x: 5.5, z: 3.5, detectable: true });
    expect(w.perception.sees).toBe(true);
    expect(w.perception.spotted).toBe(true);
    expect(w.perception.tx).toBe(5.5);
  });

  it('an undetectable target is never seen; disabled watchers are skipped', () => {
    const d = new DetectionSystem(open, 10);
    const w = d.add(makeWatcher(cfg, { ...pose }));
    for (let i = 0; i < 20; i++) d.tick(0.1, { x: 5.5, z: 3.5, detectable: false });
    expect(w.perception.awareness).toBe(0);
    w.enabled = false;
    d.tick(0.1, { x: 5.5, z: 3.5, detectable: true });
    expect(w.perception.sees).toBe(false);
  });

  it('noise within radius + hearing is heard', () => {
    expect(hears(cfg.hearing, pose, { x: 5.5, z: 7, radius: 3, source: 't' })).toBe(true);
    expect(hears(cfg.hearing, pose, { x: 5.5, z: 9, radius: 3, source: 't' })).toBe(false);
    const d = new DetectionSystem(open, 10);
    const w = d.add(makeWatcher(cfg, { ...pose }));
    d.noise({ x: 5.5, z: 0.5, radius: 2, source: 'dash' });
    d.tick(0.1, { x: 0, z: 0, detectable: true });
    expect(w.perception.noise?.source).toBe('dash');
    expect(w.perception.awareness).toBeGreaterThanOrEqual(aw.noiseBump - 0.06);
  });
});
