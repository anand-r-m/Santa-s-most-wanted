import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pause } from './pause';
import { freezesUi, silences, canOpenPause, togglePauseMenu } from './pauseRules';
import { bindPausableTimers, pausableTimeout } from './pausableTimer';
import { EventBus } from './events';
import { SceneManager } from '../scenes/SceneManager';
import type { GameContext, Scene } from '../scenes/Scene';

describe('pause rules', () => {
  it('only gameplay scenes open the menu, and never on top of another pause reason', () => {
    const p = new Pause();
    expect(canOpenPause('exterior', p)).toBe(true);
    expect(canOpenPause('interior', p)).toBe(true);
    expect(canOpenPause('duel', p)).toBe(true);
    for (const s of ['home', 'intro', 'ending', 'credits', 'summary', 'draft', 'gallery'] as const) expect(canOpenPause(s, p)).toBe(false);
    expect(canOpenPause(undefined, p)).toBe(false);
    p.set('arrest', true);
    expect(canOpenPause('exterior', p)).toBe(false);
  });
  it('toggle opens then closes, and closing always works', () => {
    const p = new Pause();
    expect(togglePauseMenu('exterior', p)).toBe(true);
    expect(p.paused).toBe(true);
    // Even if the scene changed under it, Esc can still close the menu.
    expect(togglePauseMenu('home', p)).toBe(false);
    expect(p.paused).toBe(false);
    expect(togglePauseMenu('home', p)).toBe(false);
    expect(p.paused).toBe(false);
  });
});

describe('pause freezes the game', () => {
  it('the scene manager runs no update() or background() while paused, and resumes after', async () => {
    const log: string[] = [];
    const pause = new Pause();
    const ctx = { bus: new EventBus(), pause, input: { releaseAll() {} }, post: { render() {} } } as unknown as GameContext;
    const sm = new SceneManager(ctx);
    const mk = (id: 'exterior' | 'interior'): Scene => ({ id, three: null, camera: null, enter() {}, exit() {}, update: () => void log.push(`${id}:u`), background: () => void log.push(`${id}:bg`) });
    sm.register('exterior', () => mk('exterior'));
    sm.register('interior', () => mk('interior'));
    await sm.go('exterior');
    await sm.push('interior');
    togglePauseMenu('interior', pause);
    sm.frame(0.5, 1);
    sm.frame(0.5, 2);
    expect(log).toEqual([]);
    togglePauseMenu('interior', pause);
    sm.frame(0.5, 3);
    expect(log).toEqual(['exterior:bg', 'interior:u']);
  });
});

describe('pausable timers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    bindPausableTimers(null);
    vi.useRealTimers();
  });

  it('fires after the unpaused time only', () => {
    const p = new Pause();
    bindPausableTimers(p);
    const fn = vi.fn();
    pausableTimeout(fn, 1000);
    vi.advanceTimersByTime(400);
    p.set('menu', true);
    vi.advanceTimersByTime(60_000);
    expect(fn).not.toHaveBeenCalled();
    p.set('menu', false);
    vi.advanceTimersByTime(599);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('several pause reasons: it resumes only when all are gone; a timer made while paused waits for the resume', () => {
    const p = new Pause();
    bindPausableTimers(p);
    p.set('menu', true);
    p.set('orientation', true);
    const fn = vi.fn();
    pausableTimeout(fn, 100);
    vi.advanceTimersByTime(1000);
    p.set('menu', false);
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
    p.set('orientation', false);
    vi.advanceTimersByTime(101);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('cancel works, also while paused, and without a bound Pause it is a plain timeout', () => {
    const p = new Pause();
    bindPausableTimers(p);
    const fn = vi.fn();
    const cancel = pausableTimeout(fn, 100);
    p.set('menu', true);
    cancel();
    p.set('menu', false);
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
    bindPausableTimers(null);
    pausableTimeout(fn, 50);
    vi.advanceTimersByTime(60);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('freezing the UI animations (BUGS.md S01)', () => {
  it('the pause menu and the rotate screen freeze #ui; the arrest screen and the dawn card do not', () => {
    const p = new Pause();
    for (const [reason, frozen] of [['menu', true], ['orientation', true], ['arrest', false], ['card', false]] as const) {
      p.set(reason, true);
      expect(p.paused).toBe(true);
      expect(freezesUi(p), reason).toBe(frozen);
      p.set(reason, false);
    }
  });

  it('reports a second reason while already paused', () => {
    const p = new Pause();
    const seen: string[][] = [];
    p.onReasons(() => seen.push(p.list()));
    p.set('arrest', true);
    p.set('orientation', true);
    p.set('orientation', true);
    p.set('arrest', false);
    expect(seen).toEqual([['arrest'], ['arrest', 'orientation'], ['orientation']]);
  });
});

describe('sound while paused (BUGS.md S10)', () => {
  it('the arrest report and the dawn card keep their sounds; any other pause silences the game', () => {
    const p = new Pause();
    expect(silences(p)).toBe(false);
    p.set('arrest', true);
    expect(silences(p)).toBe(false);
    p.set('orientation', true);
    expect(silences(p)).toBe(true);
  });
});
