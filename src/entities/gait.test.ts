import { describe, expect, it } from 'vitest';
import { Input } from '../core/input/input';
import { Grid } from '../world/grid';
import { FootstepNoise, scaleNoise } from '../systems/noise';
import { INTERIOR } from '../systems/interiorData';
import { isTiptoeing } from '../systems/hiding';
import { IndoorGait } from './gait';
import { PlayerMotion } from './playerMotion';
import { parsePlayer } from './playerConfig';
import playerJson from '../data/player.json';

const P = INTERIOR.player;
const base = parsePlayer(playerJson);

describe('indoor gait', () => {
  it('tiptoes by default; C toggles while W is held', () => {
    const i = new Input();
    const g = new IndoorGait(P);
    i.keyDown('KeyW');
    expect(g.update(i)).toBe(P.tiptoeFraction);
    i.endFrame();
    i.keyDown('KeyC');
    expect(g.update(i)).toBe(P.walkFraction);
    i.endFrame();
    i.keyUp('KeyC');
    expect(g.update(i)).toBe(P.walkFraction);
    expect(i.axis().y).toBe(1);
    i.keyDown('KeyC');
    expect(g.update(i)).toBe(P.tiptoeFraction);
  });

  it('either Ctrl toggles too, and a new house starts tiptoeing', () => {
    const i = new Input();
    const g = new IndoorGait(P);
    for (const [code, walking] of [['ControlLeft', true], ['ControlRight', false], ['KeyC', true]] as const) {
      i.keyDown(code);
      g.update(i);
      expect(g.walking).toBe(walking);
      i.endFrame();
      i.keyUp(code);
    }
    expect(new IndoorGait(P).walking).toBe(false);
  });

  it('touch: walks on a full push, with hysteresis', () => {
    const i = new Input();
    const g = new IndoorGait(P);
    const at = (x: number) => {
      i.setVirtualAxis(x, 0);
      return g.update(i) * x; // resulting speed fraction
    };
    expect(at(0.5)).toBeCloseTo(P.tiptoeFraction * (0.5 / P.walkPush));
    expect(at(P.walkPush - 0.01)).toBeLessThanOrEqual(P.tiptoeFraction);
    expect(g.walking).toBe(false);
    expect(at(P.walkPush)).toBeCloseTo(P.walkFraction);
    expect(at(P.walkPush - P.walkPushHysteresis / 2)).toBeCloseTo(P.walkFraction);
    at(P.walkPush - P.walkPushHysteresis - 0.01);
    expect(g.walking).toBe(false);
    at(P.walkPush - 0.01);
    expect(g.walking).toBe(false);
    i.setVirtualAxis(0, 0);
    g.update(i);
    expect(g.walking).toBe(false);
  });

  it.each([1, 1.12])('tiptoe is silent and walking is noisy (run speed x%s)', (mul) => {
    const cfg = { ...base, runSpeed: base.runSpeed * mul };
    const run = (walking: boolean) => {
      const m = new PlayerMotion(cfg, new Grid(200, 10), 2, 5);
      const steps = new FootstepNoise(scaleNoise(INTERIOR.noise, mul));
      const k = walking ? P.walkFraction : P.tiptoeFraction;
      const out = [];
      for (let t = 0; t < 180; t++) {
        m.update(1 / 60, k, 0, false);
        const n = steps.update(1 / 60, m.x, m.z, m.speed, m.dashing);
        if (n) out.push(n);
      }
      return { out, speed: m.speed };
    };
    const quiet = run(false), loud = run(true);
    expect(quiet.out).toHaveLength(0);
    expect(isTiptoeing(quiet.speed, cfg.runSpeed * P.tiptoeFraction)).toBe(true);
    expect(loud.out.length).toBeGreaterThan(3);
    expect(loud.out.at(-1)).toMatchObject({ source: 'run', radius: INTERIOR.noise.run.radius });
    expect(isTiptoeing(loud.speed, cfg.runSpeed * P.tiptoeFraction)).toBe(false);
  });
});
