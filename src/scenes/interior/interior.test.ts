/** Integration (headless, placeholder GLBs): build the cottage, run the parent on it, make noise. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AssetRegistry } from '../../core/assets/registry';
import { parseAssets } from '../../core/assets/parse';
import { FACTORIES } from '../../render/procedural';
import { DetectionSystem } from '../../world/detection';
import { parseRoom } from '../../world/roomTemplate';
import { planRoom } from '../../world/roomPlan';
import { Enemy } from '../../entities/enemies/enemy';
import { SleepingKid } from '../../entities/sleepingKid';
import { ENEMIES } from '../exterior/stealthLoop';
import { INTERIOR } from '../../systems/interiorData';
import { ToyField } from '../../systems/noise';
import { WakeMeter } from '../../systems/wakeMeter';
import { buildInterior } from './interiorBuilder';
import cottage from '../../data/rooms/cottage_medium.json';
import assetsJson from '../../data/assets.json';

const T = parseRoom(cottage, 'cottage_medium.json');
const assets = () => new AssetRegistry(parseAssets(assetsJson), FACTORIES, null);

function parentOn(seed: string) {
  const plan = planRoom(T, seed);
  const det = new DetectionSystem(plan.grid, ENEMIES.detectionHz);
  let s = 7;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const start = plan.patrol[0]!;
  const p = new Enemy({ id: 'parent#1', type: ENEMIES.types.parent!, x: start.x, z: start.z, facing: 0, waypoints: plan.patrol, rng }, plan.grid, assets(), ENEMIES);
  det.add(p.watcher);
  return { plan, det, p };
}

describe('interior build', () => {
  it('builds floors, three wall heights, fixtures, furniture, toys, cookies and lights', () => {
    const plan = planRoom(T, 'r1_village:h1');
    const b = buildInterior(plan, INTERIOR, assets(), 3, [-1, 1.2, -1.2], { yawDeg: 45, pitchDeg: 40 });
    const names = new Set<string>();
    b.root.traverse((o) => names.add(o.name));
    for (const n of ['floor:wood', 'floor:carpet', 'walls:back', 'walls:front', 'walls:inner', 'caps:front']) expect(names.has(n)).toBe(true);
    expect(b.toys.size).toBe(plan.toys.length);
    expect(b.cookies).not.toBeNull();
    expect(b.lights.length).toBeGreaterThanOrEqual(3); // fire + lamp + nightlight
    const box = (name: string) => new THREE.Box3().setFromObject(b.root.getObjectByName(name)!);
    expect(box('walls:front').max.y).toBeCloseTo(INTERIOR.walls.frontHeight);
    expect(box('walls:back').max.y).toBeCloseTo(INTERIOR.walls.backHeight);
    b.dispose();
  });

  it('the sleeping kid lies on the bed and sits up', () => {
    const kid = new SleepingKid(assets(), 12.5, 0.5, 2, 0);
    kid.update(0.016);
    const lying = new THREE.Box3().setFromObject(kid.root);
    expect(lying.max.z - lying.min.z).toBeGreaterThan(lying.max.y - lying.min.y); // longer than tall
    kid.sitUp();
    for (let i = 0; i < 60; i++) kid.update(0.016);
    const sitting = new THREE.Box3().setFromObject(kid.root);
    expect(sitting.max.y).toBeGreaterThan(lying.max.y);
  });
});

describe('parent on the cottage grid', () => {
  for (const seed of ['r1_village:h1', 'r1_village:h4', 'r1_village:h8']) {
    it(`patrols the whole route without getting stuck (${seed})`, () => {
      const { plan, det, p } = parentOn(seed);
      const reached = new Set<number>();
      for (let t = 0; t < 120; t += 1 / 30) {
        det.update(1 / 30, { x: 0, z: 0, detectable: false });
        p.update(1 / 30, t);
        plan.patrol.forEach((pt, i) => Math.hypot(pt.x - p.x, pt.z - p.z) < 0.5 && reached.add(i));
      }
      expect(reached.size).toBe(plan.patrol.length);
      expect(p.state).toBe('patrol');
    });
  }

  it('spots Santa standing in the cone and gives chase', () => {
    const { det, p } = parentOn('r1_village:h1');
    let chased = false;
    for (let t = 0; t < 20 && !chased; t += 1 / 30) {
      // Santa stands 2 m in front of the parent, wherever it goes.
      const sx = p.x + Math.sin(p.facing) * 2, sz = p.z + Math.cos(p.facing) * 2;
      det.update(1 / 30, { x: sx, z: sz, detectable: true });
      p.update(1 / 30, t);
      chased = p.state === 'chase';
    }
    expect(chased).toBe(true);
  });

  it('a toy squeak in earshot makes the parent come and look', () => {
    const { plan, det, p } = parentOn('r1_village:h1');
    const toys = new ToyField([{ id: 't', x: p.x + 2, z: p.z }], INTERIOR.noise.toy);
    for (const sq of toys.update(0.016, p.x + 2, p.z)) det.noise(toys.noise(sq));
    let reacted = false;
    for (let t = 0; t < 3 && !reacted; t += 1 / 30) {
      det.update(1 / 30, { x: 0, z: 0, detectable: false });
      p.update(1 / 30, t);
      reacted = p.state === 'suspicious' || p.state === 'search';
    }
    expect(reacted).toBe(true);
    expect(plan.grid.isSolid(Math.floor(p.x), Math.floor(p.z))).toBe(false);
  });

  it('running around the bed wakes the kid; tiptoeing past mostly does not', () => {
    const W = INTERIOR.wake, N = INTERIOR.noise;
    const bed = { x: T.bed.tile[0] + 0.5, z: T.bed.tile[1] + 1 };
    const run = new WakeMeter(W, bed.x, bed.z);
    for (let i = 0; i < 40; i++) run.hear({ x: bed.x - 1.5, z: bed.z + 1, radius: N.run.radius, source: 'run' });
    expect(run.woke).toBe(true);
    const tip = new WakeMeter(W, bed.x, bed.z);
    // ~12 steps in earshot (a pass through the bedroom), decaying between.
    for (let i = 0; i < 12; i++) {
      tip.hear({ x: bed.x - 1.5, z: bed.z + 1, radius: N.walk.radius, source: 'walk' });
      tip.update(N.walk.interval);
    }
    expect(tip.woke).toBe(false);
    expect(tip.value).toBeLessThan(W.stirringAt);
  });
});
