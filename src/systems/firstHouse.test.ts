import { describe, expect, it, vi } from 'vitest';
import { claimFirstHouse, FIRST_HOUSE } from './firstHouse';
import { Pause } from '../core/pause';
import { freezesUi, silences, togglePauseMenu } from '../core/pauseRules';
import { Watchdogs, type Snapshot } from '../core/crash/watchdogs';
import { CRASH } from '../core/crash/config';

describe('first-house card', () => {
  it('is claimed once, and only while hints are on', () => {
    const save = { seen: [] as string[], skipped: false, done: false };
    const persist = vi.fn();
    expect(claimFirstHouse(save, false, persist)).toBe(false);
    expect(claimFirstHouse(save, true, persist)).toBe(true);
    expect(claimFirstHouse(save, true, persist)).toBe(false);
    expect(save.seen).toEqual([FIRST_HOUSE]);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('its pause is accepted by the pause rules and the watchdogs', () => {
    const p = new Pause();
    p.set('house-card', true);
    expect(freezesUi(p)).toBe(false);
    expect(silences(p)).toBe(false);
    expect(togglePauseMenu('interior', p)).toBe(false);
    const dogs = new Watchdogs(CRASH.watchdog);
    const snap: Snapshot = {
      flow: 'region', scenes: ['exterior', 'interior'], switching: false, change: 1, paused: ['house-card'], shown: [],
      hp: 5, dawn: 100, controllable: true, triangles: 100, flat: false, cover: null,
    };
    for (let i = 0; i < 120; i++) expect(dogs.step(1, snap)).toEqual([]);
  });
});
