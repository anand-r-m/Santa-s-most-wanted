import { describe, expect, it } from 'vitest';
import type { Perception } from '../../world/detection';
import type { BrainTiming } from './enemyConfig';
import type { BrainEvent, BrainOptions, EnemyBrain } from './brain';
import { ChaserBrain } from './taxAgent';
import { StreamerBrain } from './youtuberKid';
import { TrapBrain } from './cameraTrap';

const timing: BrainTiming = {
  suspiciousAt: 0.2, suspiciousSeconds: 1, investigateAt: 0.5, waitSeconds: 1,
  loseSightSeconds: 2, searchSeconds: 3, scanDeg: 60, scanHz: 0.5,
};
const opts = (o: Partial<BrainOptions> = {}): BrainOptions => ({
  moves: 'patrol', timing, home: { x: 0, z: 0 }, facing: 0, waypoints: [{ x: 0, z: 0 }, { x: 5, z: 0 }], ...o,
});
const calm = (): Perception => ({ awareness: 0, spotted: false, sees: false, visibility: 0, tx: 0, tz: 0, noise: null });
const seen = (awareness: number, tx = 3, tz = 3): Perception => ({ awareness, spotted: awareness >= 1, sees: true, visibility: 1, tx, tz, noise: null });

/** Step the brain; returns every event emitted. */
function run(b: EnemyBrain, seconds: number, p: () => Perception, arrived = false, dt = 0.1): BrainEvent[] {
  const ev: BrainEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    b.update({ dt, arrived, p: p() });
    ev.push(...b.drain());
  }
  return ev;
}

describe('chaser FSM (tax agent)', () => {
  it('patrol walks its waypoints and waits at each', () => {
    const b = new ChaserBrain(opts());
    run(b, 0.1, calm);
    expect(b.state).toBe('patrol');
    expect(b.goal).toEqual({ x: 0, z: 0 });
    run(b, 0.1, calm, true); // arrived → wait
    expect(b.goal).toBeNull();
    expect(b.scan).toBe(true);
    run(b, 1.1, calm);
    run(b, 0.1, calm);
    expect(b.goal).toEqual({ x: 5, z: 0 });
  });

  it('patrol → suspicious (turns to look) → chase → search → return → patrol', () => {
    const b = new ChaserBrain(opts());
    const ev: BrainEvent[] = [];
    ev.push(...run(b, 0.1, () => seen(0.3)));
    expect(b.state).toBe('suspicious');
    expect(b.look).toEqual({ x: 3, z: 3 });
    expect(b.pace).toBe('stop');
    ev.push(...run(b, 0.1, () => seen(1, 4, 4)));
    expect(b.state).toBe('chase');
    expect(b.pace).toBe('chase');
    expect(b.goal).toEqual({ x: 4, z: 4 });
    ev.push(...run(b, 1, () => seen(1, 6, 4)));
    expect(b.lastKnown).toEqual({ x: 6, z: 4 });
    ev.push(...run(b, 2.1, calm)); // out of sight > loseSightSeconds
    expect(b.state).toBe('search');
    expect(b.searchPoint).toEqual({ x: 6, z: 4 });
    expect(b.goal).toEqual({ x: 6, z: 4 });
    ev.push(...run(b, 0.1, calm, true)); // reached the last known position → look around
    expect(b.scan).toBe(true);
    ev.push(...run(b, 3.1, calm));
    expect(b.state).toBe('return');
    ev.push(...run(b, 0.1, calm, true));
    expect(b.state).toBe('patrol');
    expect(ev).toEqual(['suspicious', 'spotted', 'lost']);
  });

  it('a faint glimpse that fades makes it shrug and return (no search)', () => {
    const b = new ChaserBrain(opts());
    run(b, 0.1, () => seen(0.25));
    expect(b.state).toBe('suspicious');
    run(b, 1.2, calm);
    expect(b.state).toBe('return');
  });

  it('a strong glimpse that fades makes it investigate', () => {
    const b = new ChaserBrain(opts());
    run(b, 0.1, () => seen(0.25));
    run(b, 0.1, () => seen(0.7, 8, 2));
    run(b, 1.2, calm);
    expect(b.state).toBe('search');
    expect(b.searchPoint).toEqual({ x: 8, z: 2 });
  });

  it('a noise makes it suspicious, then it goes to check the spot', () => {
    const b = new ChaserBrain(opts());
    run(b, 0.1, () => ({ ...calm(), noise: { x: 9, z: 1, radius: 3, source: 'dash' } }));
    expect(b.state).toBe('suspicious');
    expect(b.look).toEqual({ x: 9, z: 1 });
    run(b, 1.1, calm);
    expect(b.state).toBe('search');
    expect(b.goal).toEqual({ x: 9, z: 1 });
  });

  it('reaching the last known position blind ends the chase early', () => {
    const b = new ChaserBrain(opts());
    run(b, 0.1, () => seen(1));
    run(b, 0.1, calm, true);
    expect(b.state).toBe('search');
  });

  it('spotted again while searching → chase', () => {
    const b = new ChaserBrain(opts());
    b.dispatch(4, 4);
    expect(b.state).toBe('search');
    run(b, 0.1, () => seen(1));
    expect(b.state).toBe('chase');
  });
});

describe('streamer FSM (YouTuber kid)', () => {
  it('films instead of chasing, keeps filming while Santa is in view, then gives up', () => {
    const b = new StreamerBrain(opts({ moves: 'wander', waypoints: [], pickWander: () => ({ x: 2, z: 2 }) }));
    expect(b.goal).toEqual({ x: 2, z: 2 });
    const ev = run(b, 0.1, () => seen(1));
    expect(ev).toContain('spotted');
    expect(b.state).toBe('film');
    expect(b.pace).toBe('stop');
    expect(b.filming).toBe(true);
    run(b, 1, () => seen(1));
    expect(b.filming).toBe(true);
    run(b, 0.5, calm);
    expect(b.state).toBe('film');
    expect(b.filming).toBe(false);
    run(b, 2, calm);
    expect(b.state).toBe('return');
  });
});

describe('trap FSM (camera trap)', () => {
  it('never moves, triggers once, rearms after cooldown', () => {
    const b = new TrapBrain(opts({ moves: 'static', waypoints: [] }), 5);
    const ev = run(b, 0.1, () => seen(1));
    expect(ev).toEqual(['trigger']);
    expect(b.state).toBe('cooldown');
    expect(run(b, 4.8, () => seen(1))).toEqual([]);
    expect(run(b, 0.3, calm)).toEqual(['rearmed']);
    expect(b.state).toBe('patrol');
    expect(b.goal).toBeNull();
  });

  it('a static watcher that is only suspicious goes back to watching', () => {
    const b = new TrapBrain(opts({ moves: 'static', waypoints: [], timing: { ...timing, investigateAt: 2 } }), 5);
    run(b, 0.1, () => seen(0.3));
    expect(b.state).toBe('suspicious');
    run(b, 1.2, calm);
    run(b, 0.1, calm);
    expect(b.state).toBe('patrol');
  });
});

describe('responder (camera-trap dad)', () => {
  it('starts hidden, searches when dispatched, then goes home and disappears', () => {
    const b = new ChaserBrain(opts({ moves: 'responder', waypoints: [], home: { x: 1, z: 1 } }));
    expect(b.state).toBe('inactive');
    run(b, 1, () => seen(1));
    expect(b.state).toBe('inactive');
    b.dispatch(7, 7);
    expect(b.drain()).toEqual(['dispatched']);
    expect(b.state).toBe('search');
    run(b, 0.1, calm, true);
    run(b, 3.1, calm);
    expect(b.state).toBe('return');
    expect(b.goal).toEqual({ x: 1, z: 1 });
    const ev = run(b, 0.1, calm, true);
    expect(b.state).toBe('inactive');
    expect(ev).toContain('despawn');
  });
});
