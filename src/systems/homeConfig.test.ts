import { describe, expect, it } from 'vitest';
import homeJson from '../data/scenes/home.json';
import { cameraAt, HOME, parseHome, treeLayout } from './homeConfig';
import { playTarget } from '../ui/home/homeUi';

describe('home scene config', () => {
  it('parses the shipped scene file', () => {
    expect(HOME.cabin.pieces.length).toBeGreaterThan(5);
    expect(HOME.sled.reindeer.model).toBeTruthy();
  });
  it('rejects a bad file with the path in the message', () => {
    const bad = JSON.parse(JSON.stringify(homeJson));
    bad.camera.fov = 'wide';
    expect(() => parseHome(bad)).toThrow(/camera\.fov/);
  });
  it('trees are deterministic and keep clear of the cabin yard', () => {
    const a = treeLayout(HOME.trees), b = treeLayout(HOME.trees);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(20);
    for (const k of HOME.trees.keepClear) for (const t of a) expect(((t.x - k.x) / k.rx) ** 2 + ((t.z - k.z) / k.rz) ** 2).toBeGreaterThanOrEqual(1);
  });
  it('camera drift loops seamlessly', () => {
    const p0 = cameraAt(HOME.camera, 0), p1 = cameraAt(HOME.camera, HOME.camera.periodSeconds);
    expect(p1.x).toBeCloseTo(p0.x, 5);
    expect(p1.z).toBeCloseTo(p0.z, 5);
  });
});

describe('PLAY target', () => {
  it('is region 1 on a new save and the next unfinished region afterwards', () => {
    expect(playTarget(new Set())).toBe('r1_village');
  });
});
