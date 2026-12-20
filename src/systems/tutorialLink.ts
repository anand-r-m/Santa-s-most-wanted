/** Wires the tutorial to the bus (scopes + triggers). One instance for the whole game. */
import type { EventBus } from '../core/events';
import type { Tutorial } from './tutorial';

export function linkTutorial(bus: EventBus, t: Tutorial): () => void {
  return ((offs: (() => void)[]) => () => offs.forEach((f) => f()))([
    bus.on('interior:enter', () => t.setScope('interior')),
    bus.on('interior:exit', () => t.setScope('exterior')),
    bus.on('duel:start', () => t.setScope('duel')),
    bus.on('duel:end', () => t.setScope('exterior')),
    bus.on('noise:emitted', (n) => n.source === 'toy' && t.fire('toy')),
    bus.on('lock:riddle', () => t.fire('riddle')),
    bus.on('duel:telegraph', () => t.fire('telegraph')),
    bus.on('interior:giftPlaced', () => t.fire('giftPlaced')),
    bus.on('region:complete', () => t.finish()),
  ]);
}
