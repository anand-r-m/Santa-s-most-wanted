import { describe, expect, it } from 'vitest';
import { EventBus } from '../core/events';
import { DeliveryState, nearestInteractable, type TargetHouse } from './deliveryState';
import { DawnTimer, dawnWarmth, formatClock } from './dawnTimer';
import { DeliverySystem } from './deliverySystem';
import { parseDelivery } from './deliveryConfig';
import { loadLevel } from '../world/levelLoader';
import deliveryJson from '../data/delivery.json';
import r1 from '../data/regions/r1_village.json';

const T = (id: string, x: number, z: number): TargetHouse => ({ id, x0: x, z0: z, x1: x + 4, z1: z + 3 });
const targets = [T('a', 5, 4), T('b', 24, 4)];
const rules = { range: 1.7, dawnSeconds: 10, prompt: { label: 'Deliver', key: 'E' } };

describe('DeliveryState', () => {
  it('goes pending → delivering → delivered', () => {
    const s = new DeliveryState(targets);
    expect(s.get('a')).toBe('pending');
    expect(s.start('a')).toBe(true);
    expect(s.get('a')).toBe('delivering');
    expect(s.complete('a')).toBe(true);
    expect(s.get('a')).toBe('delivered');
    expect(s.remaining).toBe(1);
  });
  it('rejects illegal transitions', () => {
    const s = new DeliveryState(targets);
    expect(s.complete('a')).toBe(false);
    expect(s.start('nope')).toBe(false);
    s.start('a');
    expect(s.start('b')).toBe(false); // one delivery at a time
    expect(s.start('a')).toBe(false);
    s.complete('a');
    expect(s.start('a')).toBe(false); // already delivered
  });
  it('cancel returns to pending', () => {
    const s = new DeliveryState(targets);
    s.start('a');
    s.cancel('a');
    expect(s.get('a')).toBe('pending');
  });
  it('finds the nearest pending house in range, skipping delivered ones', () => {
    const s = new DeliveryState(targets);
    expect(nearestInteractable(s, 7, 8.2, 1.7)?.id).toBe('a'); // 1.2 below the footprint
    expect(nearestInteractable(s, 7, 10, 1.7)).toBeNull();
    s.start('a');
    s.complete('a');
    expect(nearestInteractable(s, 7, 8.2, 1.7)).toBeNull();
  });
});

describe('DawnTimer', () => {
  it('counts down and expires', () => {
    const t = new DawnTimer(5);
    t.update(2);
    expect(t.secondsLeft).toBe(3);
    expect(t.expired).toBe(false);
    t.update(10);
    expect(t.secondsLeft).toBe(0);
    expect(t.expired).toBe(true);
  });
  it('warmth is 0 until the warning window, then rises to 1', () => {
    expect(dawnWarmth(120, 60)).toBe(0);
    expect(dawnWarmth(60, 60)).toBe(0);
    expect(dawnWarmth(30, 60)).toBeCloseTo(0.5);
    expect(dawnWarmth(0, 60)).toBe(1);
  });
  it('formats mm:ss rounding up', () => {
    expect(formatClock(359.2)).toBe('06:00');
    expect(formatClock(61)).toBe('01:01');
    expect(formatClock(0)).toBe('00:00');
  });
});

function setup() {
  const bus = new EventBus();
  const log: string[] = [];
  bus.on('delivery:start', (p) => log.push(`start:${p.houseId}`));
  bus.on('delivery:done', (p) => log.push(`done:${p.houseId}:${p.giftsLeft}`));
  bus.on('region:complete', () => log.push('complete'));
  bus.on('region:failed', () => log.push('failed'));
  const prompts: unknown[] = [];
  bus.on('interact:prompt', (p) => prompts.push(p));
  return { bus, log, prompts, sys: new DeliverySystem(bus, targets, rules) };
}

describe('DeliverySystem', () => {
  it('prompts near a target and delivers on interact', () => {
    const { bus, sys, log, prompts } = setup();
    sys.update(0.1, 7, 8.2);
    expect(prompts).toEqual([{ label: 'Deliver', key: 'E' }]);
    bus.emit('input:interact', {});
    expect(log).toEqual(['start:a']);
    expect(sys.locked).toBe(true);
    expect(prompts.at(-1)).toBeNull();
    bus.emit('delivery:complete', { houseId: 'a' });
    expect(log).toEqual(['start:a', 'done:a:1']);
    expect(sys.locked).toBe(false);
  });
  it('does nothing when interacting away from a house', () => {
    const { bus, sys, log } = setup();
    sys.update(0.1, 15, 15);
    bus.emit('input:interact', {});
    expect(log).toEqual([]);
  });
  it('ignores a complete event for a house that was never started', () => {
    const { bus, log } = setup();
    bus.emit('delivery:complete', { houseId: 'b' });
    expect(log).toEqual([]);
  });
  it('all delivered → region complete with time left', () => {
    const { bus, sys, log } = setup();
    let payload: { secondsLeft: number; delivered: number; total: number } | null = null;
    bus.on('region:complete', (p) => (payload = p));
    sys.update(1, 7, 8.2);
    bus.emit('input:interact', {});
    bus.emit('delivery:complete', { houseId: 'a' });
    sys.update(1, 26, 8.2);
    bus.emit('input:interact', {});
    bus.emit('delivery:complete', { houseId: 'b' });
    expect(log.at(-1)).toBe('complete');
    expect(sys.status).toBe('complete');
    expect(payload).toEqual({ secondsLeft: 8, delivered: 2, total: 2 });
    sys.update(100, 0, 0); // the clock stops once the region is over
    expect(sys.status).toBe('complete');
  });
  it('timer reaching zero → failed, and the loop stops', () => {
    const { bus, sys, log } = setup();
    sys.update(9.9, 15, 15);
    expect(sys.status).toBe('playing');
    sys.update(0.2, 15, 15);
    expect(sys.status).toBe('failed');
    expect(log).toEqual(['failed']);
    sys.update(1, 7, 8.2);
    bus.emit('input:interact', {});
    expect(log).toEqual(['failed']);
  });
  it('a delivery finishing after dawn does not revive the region', () => {
    const { bus, sys, log } = setup();
    sys.update(0.1, 7, 8.2);
    bus.emit('input:interact', {});
    sys.update(11, 7, 8.2);
    bus.emit('delivery:complete', { houseId: 'a' });
    expect(log).toEqual(['start:a', 'failed']);
  });
  it('emits dawn:tick once per displayed second', () => {
    const bus = new EventBus();
    const ticks: number[] = [];
    bus.on('dawn:tick', (p) => ticks.push(p.secondsLeft));
    const sys = new DeliverySystem(bus, targets, rules);
    for (let i = 0; i < 25; i++) sys.update(0.1, 0, 0);
    expect(ticks).toEqual([10, 9, 8]);
  });
  it('dispose removes bus listeners', () => {
    const { bus, sys } = setup();
    sys.dispose();
    expect(bus.count('input:interact')).toBe(0);
    expect(bus.count('delivery:complete')).toBe(0);
  });
});

describe('shipped data', () => {
  it('delivery.json parses', () => {
    const c = parseDelivery(deliveryJson);
    expect(c.dawn.warnSeconds).toBeLessThan(360);
  });
  it('R1 has 5 target houses and a 6-minute night', () => {
    const l = loadLevel(r1, 'r1');
    expect(l.houses.filter((h) => h.target)).toHaveLength(5);
    expect(l.dawnSeconds).toBe(360);
  });
});

describe('dawn look', () => {
  it('keeps total light ≤ 1.3× night and uses only colour shifts', async () => {
    const { parseLighting } = await import('../render/lighting');
    const lightingJson = (await import('../data/lighting.json')).default;
    const night = parseLighting(lightingJson)[r1.lighting]!;
    const look = parseDelivery(deliveryJson).dawn.look;
    const n = night.hemi.intensity + night.moon.intensity + night.fill.intensity;
    const d = night.hemi.intensity * look.hemiMul + night.moon.intensity * look.moonMul + night.fill.intensity * look.fillMul;
    expect(d / n).toBeLessThanOrEqual(1.3);
    expect(look.windowMul).toBeLessThan(1);
  });
});
