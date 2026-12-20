import { describe, expect, it } from 'vitest';
import { EventBus } from '../core/events';
import { pickSpawnPoint, rowsReached, WantedMeter, WantedSystem } from './wanted';

const cfg = { max: 5, decayDelaySeconds: 10, decayPerSecond: 0.1 };

describe('WantedMeter', () => {
  it('levels are whole points of heat, clamped to 0..max', () => {
    const m = new WantedMeter(cfg);
    m.add(1);
    m.add(0.5);
    expect(m.level).toBe(1);
    expect(m.progress).toBeCloseTo(0.5);
    m.add(10);
    expect(m.level).toBe(5);
    expect(m.progress).toBe(1);
    m.add(-20);
    expect(m.level).toBe(0);
  });

  it('a filming kid builds it continuously', () => {
    const m = new WantedMeter(cfg);
    for (let i = 0; i < 50; i++) m.add(0.2 * 0.1);
    expect(m.level).toBe(1);
  });

  it('decays only after nobody has seen Santa for decayDelaySeconds', () => {
    const m = new WantedMeter(cfg);
    m.add(2);
    m.update(9, false);
    expect(m.heat).toBe(2);
    m.update(1, false); // delay reached: this step already drains
    m.update(5, false);
    expect(m.heat).toBeCloseTo(1.4);
    m.update(1, true); // seen again: the delay restarts
    m.update(9, false);
    expect(m.heat).toBeCloseTo(1.4);
    for (let i = 0; i < 400; i++) m.update(0.1, false);
    expect(m.heat).toBe(0);
  });
});

describe('WantedSystem', () => {
  it('follows wanted:add and emits wanted:changed on level changes only', () => {
    const bus = new EventBus();
    const w = new WantedSystem(bus, cfg);
    const got: [number, number][] = [];
    bus.on('wanted:changed', ({ level, prev }) => got.push([level, prev]));
    bus.emit('wanted:add', { amount: 1, source: 'tax_agent' });
    w.add(0.4);
    bus.emit('wanted:add', { amount: 1, source: 'camera_trap' });
    expect(got).toEqual([[1, 0], [2, 1]]);
    w.set(0);
    expect(got.at(-1)).toEqual([0, 2]);
    w.dispose();
    bus.emit('wanted:add', { amount: 1, source: 'x' });
    expect(w.level).toBe(0);
  });
});

describe('spawn table', () => {
  const table = [
    { level: 2, type: 'tax_agent', count: 1 },
    { level: 3, type: 'tax_agent', count: 1 },
    { level: 5, type: 'tax_agent', count: 2 },
  ];
  it('fires each row once, on the way up, including skipped levels', () => {
    expect(rowsReached(table, 0, 1)).toEqual([]);
    expect(rowsReached(table, 1, 3).map((r) => r.level)).toEqual([2, 3]);
    expect(rowsReached(table, 3, 2)).toEqual([]);
    expect(rowsReached(table, 3, 5).map((r) => r.level)).toEqual([5]);
  });

  it('spawns at the nearest edge point that is not on top of Santa', () => {
    const pts: [number, number][] = [[0, 10], [39, 10], [20, 0]];
    expect(pickSpawnPoint(pts, 3, 10, 10)).toEqual([20, 0]);
    expect(pickSpawnPoint(pts, 36, 10, 10)).toEqual([20, 0]);
    expect(pickSpawnPoint(pts, 20, 25, 10)).toEqual([0, 10]);
    expect(pickSpawnPoint([[0, 0]], 0, 0, 10)).toEqual([0, 0]); // nothing far enough → farthest
    expect(pickSpawnPoint([], 0, 0, 10)).toBeNull();
  });
});
