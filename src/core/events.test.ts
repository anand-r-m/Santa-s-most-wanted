import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './events';

describe('EventBus', () => {
  it('delivers typed payloads and unsubscribes', () => {
    const bus = new EventBus();
    const fn = vi.fn();
    const off = bus.on('wanted:changed', fn);
    bus.emit('wanted:changed', { level: 2, prev: 1 });
    expect(fn).toHaveBeenCalledWith({ level: 2, prev: 1 });
    off();
    bus.emit('wanted:changed', { level: 3, prev: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('once fires a single time', () => {
    const bus = new EventBus();
    const fn = vi.fn();
    bus.once('dawn:reached', fn);
    bus.emit('dawn:reached', {});
    bus.emit('dawn:reached', {});
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('clear removes all handlers', () => {
    const bus = new EventBus();
    bus.on('player:moved', () => {});
    bus.on('player:moved', () => {});
    expect(bus.count('player:moved')).toBe(2);
    bus.clear();
    expect(bus.count('player:moved')).toBe(0);
  });

  it('a handler can unsubscribe during emit without skipping others', () => {
    const bus = new EventBus();
    const b = vi.fn();
    const offA = bus.on('dawn:tick', () => offA());
    bus.on('dawn:tick', b);
    bus.emit('dawn:tick', { secondsLeft: 1 });
    expect(b).toHaveBeenCalledOnce();
  });
});
