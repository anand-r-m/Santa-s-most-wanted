import { describe, expect, it } from 'vitest';
import { EventBus, type GameEvents } from '../core/events';
import { InteriorFlow } from './interiorFlow';
import { ChimneyTrip } from './chimneyTrip';
import { DeliverySystem } from './deliverySystem';
import { parseInterior } from './interiorConfig';
import interiorJson from '../data/interior.json';

const C = parseInterior(interiorJson);

function step(fn: (dt: number) => void, seconds: number, dt = 1 / 60): void {
  for (let t = 0; t < seconds; t += dt) fn(dt);
}

function recorder(bus: EventBus) {
  const log: string[] = [];
  for (const k of ['interior:enter', 'interior:giftPlaced', 'interior:exit', 'delivery:start', 'delivery:complete', 'delivery:done', 'region:complete'] as (keyof GameEvents)[]) {
    bus.on(k, () => log.push(k));
  }
  return log;
}

describe('InteriorFlow', () => {
  it('drop → sneak → placing → ready → climb → out, emitting giftPlaced then exit', () => {
    const bus = new EventBus();
    const log = recorder(bus);
    const f = new InteriorFlow(bus, 'h1', C.flow);
    expect(f.phase).toBe('drop');
    expect(f.controllable).toBe(false);
    expect(f.fade).toBe(1);
    step((dt) => f.update(dt), C.flow.dropSeconds + 0.05);
    expect(f.phase).toBe('sneak');
    expect(f.fade).toBe(0);
    expect(f.controllable).toBe(true);
    expect(f.readLetter()).toBe(true);
    expect(f.placeGift()).toBe(true);
    expect(f.controllable).toBe(false);
    step((dt) => f.update(dt), C.flow.placeSeconds + 0.05);
    expect(f.phase).toBe('ready');
    expect(f.giftPlaced).toBe(true);
    expect(log).toEqual(['interior:giftPlaced']);
    expect(f.climb()).toBe(true);
    step((dt) => f.update(dt), C.flow.climbSeconds + 0.05);
    expect(f.phase).toBe('out');
    expect(f.fade).toBe(1);
    expect(log).toEqual(['interior:giftPlaced', 'interior:exit']);
  });

  it("the kid's letter must be read before the gift can be placed (objective chain read → place → escape)", () => {
    const f = new InteriorFlow(new EventBus(), 'h1', C.flow);
    step((dt) => f.update(dt), C.flow.dropSeconds + 0.05);
    expect(f.objective).toBe('read');
    expect(f.canPlaceGift).toBe(false);
    expect(f.placeGift()).toBe(false);
    expect(f.phase).toBe('sneak');
    expect(f.readLetter()).toBe(true);
    expect(f.readLetter()).toBe(false); // only once
    expect(f.objective).toBe('place');
    expect(f.canPlaceGift).toBe(true);
    f.placeGift();
    step((dt) => f.update(dt), C.flow.placeSeconds + 0.05);
    expect(f.objective).toBe('escape');
  });

  it('the exit is closed until the gift is placed; the gift is placed only once', () => {
    const f = new InteriorFlow(new EventBus(), 'h1', C.flow);
    expect(f.climb()).toBe(false); // still dropping in
    step((dt) => f.update(dt), C.flow.dropSeconds + 0.05);
    expect(f.exitActive).toBe(false);
    expect(f.climb()).toBe(false);
    f.readLetter();
    f.placeGift();
    expect(f.placeGift()).toBe(false);
    step((dt) => f.update(dt), C.flow.placeSeconds + 0.05);
    expect(f.exitActive).toBe(true);
    expect(f.placeGift()).toBe(false);
  });

  it('caught stops the flow (no exit event)', () => {
    const bus = new EventBus();
    const log = recorder(bus);
    const f = new InteriorFlow(bus, 'h1', C.flow);
    step((dt) => f.update(dt), C.flow.dropSeconds + 0.05);
    f.caught();
    step((dt) => f.update(dt), 10);
    expect(f.phase).toBe('caught');
    expect(f.controllable).toBe(false);
    expect(log).toEqual([]);
  });
});

describe('ChimneyTrip', () => {
  it('hop → sink → inside (interior:enter); waits for interior:exit; rise → delivery:complete', () => {
    const bus = new EventBus();
    const log = recorder(bus);
    const trip = new ChimneyTrip(bus, C.trip);
    bus.emit('delivery:start', { houseId: 'h1' });
    expect(trip.phase).toBe('hop');
    expect(trip.fade).toBe(0);
    step((dt) => trip.update(dt), C.trip.hopSeconds + C.trip.sinkSeconds + 0.05);
    expect(trip.phase).toBe('inside');
    expect(trip.fade).toBe(1);
    expect(log).toEqual(['delivery:start', 'interior:enter']);
    step((dt) => trip.update(dt), 30); // waits as long as the interior takes
    expect(trip.phase).toBe('inside');
    bus.emit('interior:exit', { houseId: 'other' });
    expect(trip.phase).toBe('inside'); // not ours
    bus.emit('interior:exit', { houseId: 'h1' });
    expect(trip.phase).toBe('rise');
    expect(trip.fade).toBe(1);
    step((dt) => trip.update(dt), C.trip.riseSeconds + 0.05);
    expect(trip.phase).toBe('idle');
    expect(trip.busy).toBe(false);
    expect(log.slice(-2)).toEqual(['interior:exit', 'delivery:complete']);
  });

  it('fades out during the sink and back in during the rise', () => {
    const bus = new EventBus();
    const trip = new ChimneyTrip(bus, C.trip);
    bus.emit('delivery:start', { houseId: 'h1' });
    step((dt) => trip.update(dt), C.trip.hopSeconds + 0.01);
    expect(trip.phase).toBe('sink');
    const a = trip.fade;
    step((dt) => trip.update(dt), C.trip.sinkSeconds * 0.9);
    expect(trip.fade).toBeGreaterThan(a);
  });
});

describe('outside → inside → outside (one bus)', () => {
  it('interact at the house → interior → place gift → climb out → delivery:complete → delivery:done', () => {
    const bus = new EventBus();
    const log = recorder(bus);
    const sys = new DeliverySystem(bus, [{ id: 'h1', x0: 5, z0: 4, x1: 9, z1: 7 }], { range: 1.7, dawnSeconds: 300, prompt: { label: 'Deliver', key: 'E' } });
    const trip = new ChimneyTrip(bus, C.trip);
    // The exterior scene: pushes the interior when the trip is down the chimney.
    let flow: InteriorFlow | null = null;
    bus.on('interior:enter', ({ houseId }) => (flow = new InteriorFlow(bus, houseId, C.flow)));
    const frame = (dt: number) => {
      sys.update(dt, 7, 8.2); // the dawn clock keeps running throughout
      if (trip.phase !== 'inside') trip.update(dt);
      flow?.update(dt);
    };
    frame(0.1);
    bus.emit('input:interact', {});
    expect(sys.locked).toBe(true);
    step(frame, C.trip.hopSeconds + C.trip.sinkSeconds + 0.1);
    expect(flow).not.toBeNull();
    const f = flow as unknown as InteriorFlow;
    step(frame, C.flow.dropSeconds + 0.1);
    expect(f.readLetter()).toBe(true);
    expect(f.placeGift()).toBe(true);
    step(frame, C.flow.placeSeconds + 0.1);
    const before = sys.dawn.secondsLeft;
    expect(f.climb()).toBe(true);
    step(frame, C.flow.climbSeconds + 0.1);
    expect(trip.phase).toBe('rise');
    expect(log).not.toContain('delivery:complete'); // not until Santa is back outside
    step(frame, C.trip.riseSeconds + 0.1);
    expect(log).toEqual(['delivery:start', 'interior:enter', 'interior:giftPlaced', 'interior:exit', 'delivery:complete', 'delivery:done', 'region:complete']);
    expect(sys.state.delivered).toBe(1);
    expect(sys.dawn.secondsLeft).toBeLessThan(before);
  });
});
