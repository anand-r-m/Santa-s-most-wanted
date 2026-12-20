import { describe, expect, it } from 'vitest';
import { Grid } from '../world/grid';
import { moveAndCollide } from '../world/collision';
import { parsePlayer } from './playerConfig';
import { PlayerMotion, animWeights } from './playerMotion';
import { clampAxis } from './cameraFollow';
import playerJson from '../data/player.json';

const cfg = parsePlayer(playerJson);

function room(): Grid {
  const g = new Grid(10, 10);
  g.fillSolid(0, 0, 10, 1);
  g.fillSolid(0, 9, 10, 1);
  g.fillSolid(0, 0, 1, 10);
  g.fillSolid(9, 0, 1, 10);
  return g;
}

describe('moveAndCollide', () => {
  it('moves freely in open space', () => {
    const r = moveAndCollide(room(), 5, 5, 1, -0.5, 0.3);
    expect(r.x).toBeCloseTo(6);
    expect(r.z).toBeCloseTo(4.5);
    expect(r.hitX || r.hitZ).toBe(false);
  });
  it('stops flush against a wall', () => {
    const r = moveAndCollide(room(), 5, 5, 10, 0, 0.3);
    expect(r.hitX).toBe(true);
    expect(r.x).toBeCloseTo(9 - 0.3, 2);
  });
  it('slides along a wall on the free axis', () => {
    const r = moveAndCollide(room(), 5, 5, 10, 2, 0.3);
    expect(r.hitX).toBe(true);
    expect(r.z).toBeCloseTo(7, 5);
  });
  it('cannot tunnel through a 1 m wall at dash speed', () => {
    const r = moveAndCollide(room(), 8, 5, 6, 0, 0.3);
    expect(r.x).toBeLessThan(9);
  });
  it('treats out-of-bounds as solid', () => {
    const g = new Grid(4, 4);
    const r = moveAndCollide(g, 1.5, 1.5, -5, -5, 0.3);
    expect(r.x).toBeGreaterThanOrEqual(0.3);
    expect(r.z).toBeGreaterThanOrEqual(0.3);
  });
  it('collides with a single solid tile (not just edges)', () => {
    const g = room();
    g.setSolid(5, 5);
    const r = moveAndCollide(g, 3, 5.5, 4, 0, 0.3);
    expect(r.x).toBeCloseTo(5 - 0.3, 2);
  });
});

describe('PlayerMotion', () => {
  it('accelerates smoothly to run speed and decelerates to rest', () => {
    const m = new PlayerMotion(cfg, room(), 5, 5);
    m.update(0.016, 1, 0, false);
    expect(m.speed).toBeGreaterThan(0);
    expect(m.speed).toBeLessThan(cfg.runSpeed);
    for (let i = 0; i < 30; i++) m.update(0.016, 1, 0, false);
    expect(m.vx).toBeCloseTo(cfg.runSpeed, 3);
    for (let i = 0; i < 30; i++) m.update(0.016, 0, 0, false);
    expect(m.speed).toBeCloseTo(0, 3);
  });
  it('scales speed by stick deflection', () => {
    const m = new PlayerMotion(cfg, room(), 5, 5);
    for (let i = 0; i < 40; i++) m.update(0.016, 0.5, 0, false);
    expect(m.vx).toBeCloseTo(cfg.runSpeed * 0.5, 3);
  });
  it('stops against walls and zeroes blocked velocity', () => {
    const m = new PlayerMotion(cfg, room(), 8, 5);
    for (let i = 0; i < 60; i++) m.update(0.016, 1, 0, false);
    expect(m.x).toBeLessThan(9 - cfg.radius + 0.01);
    expect(m.vx).toBe(0);
  });
  it('dash: starts, grants i-frames, then goes on cooldown', () => {
    const m = new PlayerMotion(cfg, room(), 3, 5);
    expect(m.update(0.016, 1, 0, true)).toBe(true);
    expect(m.dashing).toBe(true);
    expect(m.invulnerable).toBe(true);
    expect(m.vx).toBeCloseTo(cfg.dash.speed);
    // second press mid-dash does nothing
    expect(m.update(0.016, 1, 0, true)).toBe(false);
    // dash ends, i-frames end, cooldown still running
    for (let i = 0; i < Math.ceil(cfg.dash.invuln / 0.016) + 2; i++) m.update(0.016, 0, 0, false);
    expect(m.dashing).toBe(false);
    expect(m.invulnerable).toBe(false);
    expect(m.dashReady).toBe(false);
    expect(m.update(0.016, 0, 0, true)).toBe(false);
  });
  it('dash cooldown expires and allows another dash', () => {
    const m = new PlayerMotion(cfg, room(), 5, 5);
    m.update(0.016, 0, 1, true);
    let t = 0;
    while (t < cfg.dash.cooldown - 0.05) { m.update(0.016, 0, 0, true); t += 0.016; }
    expect(m.dashReady).toBe(false);
    t = 0;
    while (t < 0.1) { m.update(0.016, 0, 0, false); t += 0.016; }
    expect(m.dashReady).toBe(true);
    expect(m.update(0.016, 0, 0, true)).toBe(true);
  });
  it('dash without input uses the facing direction', () => {
    const m = new PlayerMotion(cfg, room(), 5, 5);
    m.facing = Math.PI / 2; // +x
    m.update(0.016, 0, 0, true);
    expect(m.vx).toBeGreaterThan(0);
    expect(Math.abs(m.vz)).toBeLessThan(1e-6);
  });
  it('dash cannot pass through walls', () => {
    const m = new PlayerMotion(cfg, room(), 7.5, 5);
    m.update(0.016, 1, 0, true);
    for (let i = 0; i < 20; i++) m.update(0.016, 1, 0, false);
    expect(m.x).toBeLessThan(9);
  });
});

describe('animWeights', () => {
  it('blends idle → walk → run and sums to 1', () => {
    for (const s of [0, 1, 2.6, 4, 5.6, 9]) {
      const w = animWeights(s, 2.6, 5.6);
      expect(w.idle + w.walk + w.run).toBeCloseTo(1);
    }
    expect(animWeights(0, 2.6, 5.6).idle).toBe(1);
    expect(animWeights(2.6, 2.6, 5.6).walk).toBeCloseTo(1);
    expect(animWeights(5.6, 2.6, 5.6).run).toBeCloseTo(1);
  });
});

describe('clampAxis', () => {
  it('clamps with a margin and centres small levels', () => {
    expect(clampAxis(0, 40, 4)).toBe(4);
    expect(clampAxis(100, 40, 4)).toBe(36);
    expect(clampAxis(20, 40, 4)).toBe(20);
    expect(clampAxis(1, 6, 4)).toBe(3);
  });
});

describe('parsePlayer', () => {
  it('rejects walk >= run', () => {
    expect(() => parsePlayer({ ...playerJson, walkSpeed: 9 })).toThrow(/walkSpeed/);
  });
});
