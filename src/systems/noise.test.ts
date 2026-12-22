import { describe, expect, it } from 'vitest';
import { FootstepNoise, ToyField, gaitFor } from './noise';
import { WakeMeter } from './wakeMeter';
import { parseInterior } from './interiorConfig';
import { DetectionSystem, hears, makeWatcher } from '../world/detection';
import { Grid } from '../world/grid';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import interiorJson from '../data/interior.json';

const C = parseInterior(interiorJson);
const N = C.noise;

/** Run `seconds` of footsteps at a constant speed; return every noise made. */
function walk(f: FootstepNoise, speed: number, seconds: number, dashing = false) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const n = f.update(1 / 60, 0, 0, speed, dashing);
    if (n) out.push(n);
  }
  return out;
}

describe('gait + footstep noise', () => {
  it('classifies speed into still / walk / run / dash', () => {
    expect(gaitFor(N, 0, false)).toBe('still');
    expect(gaitFor(N, N.silentBelow + 0.1, false)).toBe('walk');
    expect(gaitFor(N, N.runAbove + 0.1, false)).toBe('run');
    expect(gaitFor(N, 0, true)).toBe('dash');
  });

  it('standing still is silent', () => {
    expect(walk(new FootstepNoise(N), 0, 3)).toHaveLength(0);
  });

  it('walking makes small, sparse noises; running makes bigger, more frequent ones', () => {
    const w = walk(new FootstepNoise(N), (N.silentBelow + N.runAbove) / 2, 3);
    const r = walk(new FootstepNoise(N), N.runAbove + 1, 3);
    expect(w.length).toBeGreaterThan(0);
    expect(r.length).toBeGreaterThan(w.length);
    expect(w.every((n) => n.radius === N.walk.radius && n.source === 'walk')).toBe(true);
    expect(r.every((n) => n.radius === N.run.radius && n.source === 'run')).toBe(true);
    expect(N.run.radius).toBeGreaterThan(N.walk.radius);
    // One step per interval (± the half-interval start).
    expect(w.length).toBe(Math.floor((3 - N.walk.interval / 2) / N.walk.interval) + 1);
  });

  it('a dash is one big noise and no footsteps while dashing', () => {
    const f = new FootstepNoise(N);
    expect(walk(f, 15, 0.15, true)).toHaveLength(0);
    const d = f.dash(1, 2);
    expect(d).toEqual({ x: 1, z: 2, radius: N.dashRadius, source: 'dash' });
    expect(N.dashRadius).toBeGreaterThan(N.run.radius);
  });
});

describe('toys', () => {
  const field = () => new ToyField([{ id: 'duck', x: 5, z: 5 }], N.toy);

  it('squeaks once when stepped on, not while standing on it', () => {
    const f = field();
    expect(f.update(0.016, 3, 5)).toHaveLength(0);
    expect(f.update(0.016, 5, 5).map((t) => t.id)).toEqual(['duck']);
    expect(f.update(0.016, 5.1, 5)).toHaveLength(0);
    expect(f.noise(f.toys[0]!)).toMatchObject({ radius: N.toy.radius, source: 'toy' });
  });

  it('re-squeaks after stepping off and back on once the cooldown passed', () => {
    const f = field();
    f.update(0.016, 5, 5);
    f.update(0.016, 3, 5); // off
    expect(f.update(0.016, 5, 5)).toHaveLength(0); // still cooling down
    f.update(N.toy.cooldown, 3, 5);
    expect(f.update(0.016, 5, 5)).toHaveLength(1);
  });

  it('shows its ring only when Santa is close', () => {
    const f = field();
    expect(f.near(5, 5 + N.toy.approachRadius - 0.1)).toHaveLength(1);
    expect(f.near(5, 5 + N.toy.approachRadius + 0.1)).toHaveLength(0);
  });
});

describe('hearing (detection module)', () => {
  const pose = { x: 10, z: 10, facing: 0 };
  it('a noise is heard within its radius + the hearing radius', () => {
    const h = { radius: 2 };
    expect(hears(h, pose, { x: 10 + N.walk.radius + 2 - 0.01, z: 10, radius: N.walk.radius, source: 'walk' })).toBe(true);
    expect(hears(h, pose, { x: 10 + N.walk.radius + 2 + 0.01, z: 10, radius: N.walk.radius, source: 'walk' })).toBe(false);
    // Running is heard from further away than walking.
    const at = { x: 10 + N.walk.radius + 2.5, z: 10 };
    expect(hears(h, pose, { ...at, radius: N.walk.radius, source: 'walk' })).toBe(false);
    expect(hears(h, pose, { ...at, radius: N.run.radius, source: 'run' })).toBe(true);
  });

  it('the parent hears a toy squeak through the DetectionSystem', () => {
    const t = ENEMIES.types.parent!;
    const w = makeWatcher({ vision: t.vision, awareness: t.awareness, hearing: t.hearing }, { x: 2, z: 2, facing: 0 });
    const sys = new DetectionSystem(new Grid(20, 20), 10);
    sys.add(w);
    sys.noise({ x: 2 + N.toy.radius + t.hearing.radius - 0.5, z: 2, radius: N.toy.radius, source: 'toy' });
    sys.tick(0.1, { x: 19, z: 19, detectable: true });
    expect(w.perception.noise?.source).toBe('toy');
    expect(w.perception.awareness).toBeGreaterThanOrEqual(t.awareness.noiseBump);
    w.perception.noise = null;
    sys.noise({ x: 2 + N.walk.radius + t.hearing.radius + 1, z: 2, radius: N.walk.radius, source: 'walk' });
    sys.tick(0.1, { x: 19, z: 19, detectable: true });
    expect(w.perception.noise).toBeNull();
  });
});

describe('wake meter', () => {
  const W = C.wake;
  const meter = () => new WakeMeter(W, 0, 0);
  const at = (d: number, source: string, radius: number) => ({ x: d, z: 0, radius, source });

  it('fills from heard noise: a toy next to the bed adds its full amount', () => {
    const m = meter();
    expect(m.hear(at(0, 'toy', N.toy.radius))).toBeCloseTo(W.amounts.toy!);
    expect(m.state).toBe(W.amounts.toy! >= W.stirringAt ? 'stirring' : 'asleep');
  });

  it('louder sources fill more; far noises fill less; out of range fills nothing', () => {
    expect(meter().amountFor(at(1, 'run', N.run.radius))).toBeGreaterThan(meter().amountFor(at(1, 'walk', N.walk.radius)));
    const near = meter().amountFor(at(0.5, 'run', N.run.radius));
    const far = meter().amountFor(at(N.run.radius + W.hearing - 0.1, 'run', N.run.radius));
    expect(far).toBeGreaterThan(0);
    expect(far).toBeLessThan(near);
    expect(meter().amountFor(at(N.run.radius + W.hearing + 0.1, 'run', N.run.radius))).toBe(0);
  });

  it('decays slowly, only after a quiet spell', () => {
    const m = meter();
    m.hear(at(0, 'toy', N.toy.radius));
    const v = m.value;
    m.update(W.decayDelaySeconds * 0.9);
    expect(m.value).toBe(v);
    m.update(W.decayDelaySeconds * 0.1 + 1);
    expect(m.value).toBeCloseTo(v - W.decayPerSecond * 1, 5);
    m.update(1000);
    expect(m.value).toBe(0);
  });

  it('full = woke: latched, announced exactly once, deaf afterwards; sleep() resets', () => {
    const m = meter();
    while (!m.woke) m.hear(at(0, 'toy', N.toy.radius));
    expect(m.value).toBe(1);
    expect(m.state).toBe('awake');
    expect(m.takeWoke()).toBe(true);
    expect(m.takeWoke()).toBe(false);
    m.update(1000);
    expect(m.value).toBe(1);
    expect(m.hear(at(0, 'toy', N.toy.radius))).toBe(0);
    m.sleep(0.2);
    expect(m.state).toBe('asleep');
    expect(m.value).toBeCloseTo(0.2);
  });

  it('three toys next to the bed wake the kid (board: a toy = +35%)', () => {
    const m = meter();
    for (let i = 0; i < 3; i++) m.hear(at(0, 'toy', N.toy.radius));
    expect(m.woke).toBe(true);
  });
});
