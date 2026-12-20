import { describe, expect, it } from 'vitest';
import { WakeMeter } from './wakeMeter';
import { kidTalkEffect } from './kidTalk';
import { INTERIOR } from './interiorData';
import { loadLevel } from '../world/levelLoader';
import { riddleHouseIds } from '../scenes/exterior/riddleLink';
import r1 from '../data/regions/r1_village.json';

const rules = { successWake: INTERIOR.talk.successWake, okayWake: INTERIOR.talk.okayWake, failWanted: INTERIOR.kidWoke.wanted };

function wokeMeter(): WakeMeter {
  const w = new WakeMeter(INTERIOR.wake, 0, 0);
  w.value = 1;
  w.woke = true;
  expect(w.takeWoke()).toBe(true);
  return w;
}

describe('talk your way out → the wake meter', () => {
  it('success: back to sleep at 40%, and the kid can wake again later', () => {
    const w = wokeMeter();
    w.sleep(kidTalkEffect('success', rules).wakeReset!);
    expect(w.value).toBeCloseTo(0.4);
    expect(w.state).toBe('stirring');
    expect(w.woke).toBe(false);
    w.value = 1;
    w.woke = true;
    expect(w.takeWoke()).toBe(true);
  });

  it('okay: the meter only drops to 70% (a light sleeper)', () => {
    const w = wokeMeter();
    w.sleep(kidTalkEffect('okay', rules).wakeReset!);
    expect(w.value).toBeCloseTo(0.7);
  });
});

describe('R1 riddle locks', () => {
  it('3 of the 5 target chimneys have a riddle lock (set per house in the level JSON)', () => {
    const level = loadLevel(r1, 'r1_village.json');
    expect(level.houses.filter((h) => h.target)).toHaveLength(5);
    expect(riddleHouseIds(level)).toHaveLength(3);
  });
});
