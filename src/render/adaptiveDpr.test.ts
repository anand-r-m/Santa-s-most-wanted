import { describe, expect, it } from 'vitest';
import { AdaptiveDpr } from './adaptiveDpr';

const CFG = { minFps: 40, windowSeconds: 3, steps: [1, 0.75, 0.6, 0.5], gain: 1.08, keepBelowFps: 24, retrySeconds: 20 };
/** Plays `seconds` on a device whose fps depends on the scale; returns every scale it went through. */
function play(fps: (scale: number) => number, seconds = 60): number[] {
  const a = new AdaptiveDpr(CFG), seen = [a.scale];
  for (let t = 0; t < seconds; ) {
    const dt = 1 / fps(a.scale);
    t += dt;
    if (a.frame(dt)) seen.push(a.scale);
  }
  return seen;
}

describe('AdaptiveDpr', () => {
  it('leaves a fast device alone', () => expect(play(() => 60)).toEqual([1]));
  it('steps down until a weak GPU keeps up, then stays', () => expect(play((s) => Math.min(60, 20 / (s * s)))).toEqual([1, 0.75, 0.6]));
  it('gives the sharp picture back when resolution was not the problem', () => expect(play(() => 30, 20)).toEqual([1, 0.75, 1]));
  it('tries again later: another program may have been the cause', () => {
    let t = 0;
    const a = new AdaptiveDpr(CFG);
    for (; t < 60; t += 1 / 30) a.frame(t < 10 ? 1 / 30 : a.scale < 1 ? 1 / 55 : 1 / 34);
    expect(a.scale).toBe(0.75);
  });
  it('keeps every step when the game is badly slow', () => expect(play(() => 15)).toEqual([1, 0.75, 0.6, 0.5]));
  it('stops at the lowest step', () => expect(play((s) => 8 / (s * s))).toEqual([1, 0.75, 0.6, 0.5]));
  it('ignores hitches', () => {
    const a = new AdaptiveDpr(CFG);
    for (let i = 0; i < 100; i++) expect(a.frame(0.9)).toBe(false);
  });
});
