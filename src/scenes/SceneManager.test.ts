import { describe, expect, it } from 'vitest';
import { EventBus, type SceneId } from '../core/events';
import { Pause } from '../core/pause';
import { SceneManager } from './SceneManager';
import type { GameContext, Scene } from './Scene';

function fake(id: SceneId, log: string[]): Scene {
  return {
    id, three: null, camera: null,
    enter: () => void log.push(`${id}:enter`),
    update: () => void log.push(`${id}:update`),
    exit: () => void log.push(`${id}:exit`),
    suspend: () => void log.push(`${id}:suspend`),
    resume: (r) => void log.push(`${id}:resume:${String(r?.houseId)}`),
    background: () => void log.push(`${id}:bg`),
  };
}

function setup() {
  const log: string[] = [];
  const bus = new EventBus();
  const pause = new Pause();
  const ctx = { bus, pause, input: { releaseAll() {} }, post: { render() {} } } as unknown as GameContext;
  const sm = new SceneManager(ctx);
  sm.register('exterior', () => fake('exterior', log));
  sm.register('interior', () => fake('interior', log));
  return { log, bus, pause, sm };
}

describe('SceneManager stack', () => {
  it('push suspends the scene below; it only gets background() until the top pops', async () => {
    const { log, bus, sm } = setup();
    await sm.go('exterior');
    await sm.push('interior');
    expect(sm.depth).toBe(2);
    log.length = 0;
    sm.frame(0.016, 0);
    expect(log).toEqual(['exterior:bg', 'interior:update']);
    log.length = 0;
    bus.emit('scene:pop', { result: { houseId: 'h1' } });
    expect(sm.depth).toBe(2); // deferred to the next frame
    sm.frame(0.016, 0);
    expect(log).toEqual(['interior:exit', 'exterior:resume:h1', 'exterior:update']);
    expect(sm.current?.id).toBe('exterior');
  });

  it('order on push: the new scene enters before the old one is suspended', async () => {
    const { log, sm } = setup();
    await sm.go('exterior');
    log.length = 0;
    await sm.push('interior');
    expect(log).toEqual(['interior:enter', 'exterior:suspend']);
  });

  it('go() replaces the whole stack (e.g. arrest → retry from inside a house)', async () => {
    const { log, sm } = setup();
    await sm.go('exterior');
    await sm.push('interior');
    log.length = 0;
    await sm.go('exterior');
    expect(log).toEqual(['interior:exit', 'exterior:exit', 'exterior:enter']);
    expect(sm.depth).toBe(1);
  });

  it('paused: neither the top nor the background scenes update', async () => {
    const { log, pause, sm } = setup();
    await sm.go('exterior');
    await sm.push('interior');
    pause.set('menu', true);
    log.length = 0;
    sm.frame(0.016, 0);
    expect(log).toEqual([]);
  });

  it('pop with a single scene does nothing', async () => {
    const { log, bus, sm } = setup();
    await sm.go('exterior');
    bus.emit('scene:pop', {});
    log.length = 0;
    sm.frame(0.016, 0);
    expect(log).toEqual(['exterior:update']);
  });
});

describe('duel on top of the exterior', () => {
  it('the exterior (and so every other enemy) is frozen: only its background clock runs while the duel is on top', async () => {
    const log: string[] = [];
    const bus = new EventBus();
    const ctx = { bus, pause: new Pause(), input: { releaseAll() {} }, post: { render() {} } } as unknown as GameContext;
    const sm = new SceneManager(ctx);
    sm.register('exterior', () => fake('exterior', log));
    sm.register('duel', () => fake('duel', log));
    await sm.go('exterior');
    await sm.push('duel');
    log.length = 0;
    sm.frame(0.016, 0);
    expect(log).toEqual(['exterior:bg', 'duel:update']);
    bus.emit('scene:pop', { result: { outcome: 'win' } });
    log.length = 0;
    sm.frame(0.016, 0);
    expect(log).toContain('exterior:update');
    expect(sm.depth).toBe(1);
  });
});

describe('transitions are never lost or half done', () => {
  /** An interior whose enter() waits until `open()` is called. */
  function slow() {
    const s = setup();
    let open = () => {};
    const errors: string[] = [];
    s.sm.onError = (code) => errors.push(code);
    s.sm.register('interior', () => ({ ...fake('interior', s.log), enter: () => new Promise<void>((r) => (open = r)) }));
    s.sm.register('home', () => fake('home', s.log));
    return { ...s, errors, open: () => open() };
  }

  it('quit while an interior loads: the interior is thrown away and home opens', async () => {
    const { sm, open, log } = slow();
    await sm.go('exterior');
    const p = sm.push('interior');
    void sm.go('home');
    open();
    await p;
    expect(sm.ids).toEqual(['home']);
    expect(log.filter((l) => l.endsWith(':exit'))).toEqual(['interior:exit', 'exterior:exit']);
  });

  it('a throwing enter or exit is reported and does not block the next switch', async () => {
    const { sm, errors, log } = slow();
    sm.register('duel', () => ({ ...fake('duel', log), enter: () => { throw new Error('x'); }, exit: () => { throw new Error('y'); } }));
    await sm.go('exterior');
    await sm.push('duel');
    expect(errors).toEqual(['duel.enter']);
    expect(sm.ids).toEqual(['exterior']);
    await sm.go('home');
    expect(sm.ids).toEqual(['home']);
  });

  it('a closed scene reports any later update, and is not drawn after replacing itself', async () => {
    const { sm, errors, log, bus } = slow();
    let ext!: Scene;
    sm.register('exterior', () => (ext = { ...fake('exterior', log), update: () => bus.emit('scene:change', { to: 'home' }) }));
    await sm.go('exterior');
    sm.frame(0.016, 0);
    await Promise.resolve();
    expect(errors).toEqual([]);
    ext.update(0.016, 0);
    expect(errors).toEqual(['disposed-scene']);
  });
});
