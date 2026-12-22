/** S26: the USE button on phones follows `interact:prompt`, so an elf in range must announce one. */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EventBus } from '../../core/events';
import { NorthPoleView } from './northPoleView';

describe('North Pole elf prompt', () => {
  it('goes out through interact:prompt, and clears when Santa walks away', () => {
    const el = () => ({ style: {}, append() {}, remove() {}, querySelector: () => null });
    vi.stubGlobal('document', { createElement: el });
    const bus = new EventBus();
    const prompts: (string | null)[] = [];
    bus.on('interact:prompt', (p) => prompts.push(p?.label ?? null));
    const mesh = () => ({ root: new THREE.Group() });
    const ctx = { bus, debug: null, ui: { el: el() }, input: { pressed: () => false }, assets: { create: mesh, get: mesh } };
    const player = { x: 5.5, z: 5.5 };
    const level = { northPole: true, bossGate: null, elves: [{ id: 'e1', tile: [5, 5], x: 5.5, z: 5.5, lock: 'none', line: 'hi' }], grid: { w: 20, h: 20 } };
    const view = new NorthPoleView(ctx as never, new THREE.Scene(), level as never, player as never, { locked: false } as never, () => true, () => {});
    view.update(0.016, 0);
    view.update(0.016, 0);
    player.x = 15;
    view.update(0.016, 0);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toBeTruthy();
    expect(prompts[1]).toBeNull();
    vi.unstubAllGlobals();
  });
});
