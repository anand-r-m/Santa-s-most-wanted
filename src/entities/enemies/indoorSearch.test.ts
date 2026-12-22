/** The house parent vs hiding spots: the real brain, mover and detection on real room plans. */
import { describe, expect, it } from 'vitest';
import { AssetRegistry } from '../../core/assets/registry';
import { parseAssets } from '../../core/assets/parse';
import { FACTORIES } from '../../render/procedural';
import { distToRect } from '../../systems/hiding';
import { ROOMS } from '../../scenes/interior/rooms';
import { ENEMIES } from '../../scenes/exterior/stealthLoop';
import { DetectionSystem } from '../../world/detection';
import { planRoom, type HideRect } from '../../world/roomPlan';
import { findPath, nearestFree } from '../../world/pathfinding';
import assetsJson from '../../data/assets.json';
import { Enemy } from './enemy';

const TYPE = ENEMIES.types.parent!;
const RULES = TYPE.indoor!;
const DT = 1 / 30;
type Pt = { x: number; z: number };

function house(roomId = 'cottage_medium', seed = 'r1_village:h1') {
  const plan = planRoom(ROOMS[roomId]!, seed);
  const det = new DetectionSystem(plan.grid, ENEMIES.detectionHz);
  const start = plan.patrol[0]!;
  const assets = new AssetRegistry(parseAssets(assetsJson), FACTORIES, null);
  const p = new Enemy({ id: 'parent#1', type: TYPE, x: start.x, z: start.z, facing: 0, waypoints: plan.patrol, rng: () => 0.5 }, plan.grid, assets, ENEMIES);
  det.add(p.watcher);
  let t = 0;
  /** One frame as interiorStealth runs it: hidden → undetectable, faster drain, spot reported to the brain. */
  const frame = (santa: Pt, spot: HideRect | null = null) => {
    p.brain.indoor!.occupied = spot;
    det.update(DT, { ...santa, detectable: spot === null, decayMul: spot ? RULES.hiddenDecayMul : 1 });
    p.update(DT, (t += DT));
  };
  const place = (at: Pt) => {
    p.mover.x = at.x;
    p.mover.z = at.z;
  };
  return { plan, p, frame, place };
}

/** A walkable tile centre beside a hide footprint. */
function beside(h: HideRect, grid: ReturnType<typeof house>['plan']['grid']): Pt {
  const n = nearestFree(grid, Math.floor(h.x0), Math.floor(h.z1), 2)!;
  return { x: n[0] + 0.5, z: n[1] + 0.5 };
}
const gap = (p: Pt, h: HideRect) => distToRect(p.x, p.z, h);
const away: Pt = { x: -50, z: -50 };

/** Longest unbroken spell of standing still within `crowdRadius` of the spot. */
function watchLinger(h: ReturnType<typeof house>, spot: HideRect, santa: Pt, seconds: number): number {
  let worst = 0, run = 0;
  for (let t = 0; t < seconds; t += DT) {
    const x = h.p.x, z = h.p.z;
    h.frame(santa, spot);
    run = Math.hypot(h.p.x - x, h.p.z - z) < 1e-4 && gap(h.p, spot) <= RULES.crowdRadius ? run + DT : 0;
    worst = Math.max(worst, run);
  }
  return worst;
}

describe('house parent and hiding spots', () => {
  for (const roomId of Object.keys(ROOMS)) {
    it(`${roomId}: Santa hides during a search → the parent leaves within the search time, from every spot`, () => {
      for (let i = 0; i < house(roomId).plan.hides.length; i++) {
        const h = house(roomId);
        const spot = h.plan.hides[i]!, santa = beside(spot, h.plan.grid);
        h.p.brain.dispatch(santa.x, santa.z);
        h.frame(away);
        expect(h.p.state).toBe('search');
        let t = 0;
        for (; h.p.state === 'search' && t < 10; t += DT) h.frame(santa, spot);
        expect(t, spot.id).toBeLessThanOrEqual(RULES.searchMaxSeconds + 0.1);
        expect(watchLinger(h, spot, santa, 20), spot.id).toBeLessThanOrEqual(RULES.crowdSeconds + 0.1);
        // Once back on his round, every pause is well away from the spot.
        for (let s = 0; s < 30; s += DT) {
          h.frame(santa, spot);
          if (h.p.brain.pace === 'stop') expect(gap(h.p, spot), spot.id).toBeGreaterThan(RULES.crowdRadius);
        }
      }
    });
  }

  it('stops about 2 m short of the occupied spot, says Hmm, and walks off', () => {
    const h = house();
    const spot = h.plan.hides.find((x) => x.id === 'sofa')!, santa = beside(spot, h.plan.grid);
    h.place({ x: 9.5, z: 4.5 });
    expect(findPath(h.plan.grid, [9, 3], [Math.floor(santa.x), Math.floor(santa.z)]).length).toBeGreaterThan(0);
    h.place({ x: 9.5, z: 3.5 });
    h.p.brain.dispatch(santa.x, santa.z);
    let looked = 0, closest = Infinity, endedAt = 0;
    for (let t = 0; t < 10 && !endedAt; t += DT) {
      h.frame(santa, spot);
      if (h.p.brain.looking) looked += DT;
      closest = Math.min(closest, gap(h.p, spot));
      if (h.p.state !== 'search') endedAt = t;
    }
    expect(looked).toBeGreaterThan(0.5);
    expect(looked).toBeLessThanOrEqual(RULES.lookSeconds + 0.1);
    expect(closest).toBeGreaterThan(RULES.crowdRadius);
    for (let s = 0; s < 3; s += DT) h.frame(santa, spot);
    expect(gap(h.p, spot)).toBeGreaterThan(RULES.crowdRadius);
  });

  it('standing beside the spot when Santa slips in, he moves off within a second', () => {
    const h = house();
    const spot = h.plan.hides.find((x) => x.id === 'sofa')!, santa = beside(spot, h.plan.grid);
    h.p.brain.dispatch(santa.x, santa.z);
    h.place(santa);
    expect(watchLinger(h, spot, santa, 8)).toBeLessThanOrEqual(RULES.crowdSeconds + 0.1);
    expect(gap(h.p, spot)).toBeGreaterThan(RULES.crowdRadius);
  });

  it('a calm parent walks past a pause point beside the occupied spot', () => {
    const h = house();
    // A spot wrapped around the second pause point: the data rule forbids this, the brain copes anyway.
    const q = h.plan.patrol[1]!;
    const spot = { id: 'x', x0: q.x - 0.2, z0: q.z - 0.2, x1: q.x + 0.2, z1: q.z + 0.2 };
    expect(watchLinger(h, spot, q, 60)).toBe(0);
    expect(h.p.state).toBe('patrol');
  });

  it('awareness drains 3x faster while Santa is hidden', () => {
    const drop = (hidden: boolean) => {
      const h = house();
      h.p.watcher.awareness.value = 1;
      for (let i = 0; i < 6; i++) h.frame(away, hidden ? h.plan.hides[0]! : null);
      return 1 - h.p.watcher.awareness.value;
    };
    expect(drop(true)).toBeCloseTo(drop(false) * 3);
  });

  it('the near radius ignores a hidden Santa', () => {
    const h = house();
    const spot = h.plan.hides.find((x) => x.id === 'sofa')!;
    for (let i = 0; i < 30; i++) h.frame({ x: h.p.x, z: h.p.z - 0.3 }, spot);
    expect(h.p.watcher.perception.sees).toBe(false);
    expect(h.p.watcher.awareness.value).toBe(0);
    for (let i = 0; i < 10; i++) h.frame({ x: h.p.x, z: h.p.z - 0.3 });
    expect(h.p.watcher.awareness.value).toBeGreaterThan(0);
  });

  it('hiding after losing him in a chase ends the chase short of the spot', () => {
    const h = house();
    const spot = h.plan.hides.find((x) => x.id === 'sofa')!, santa = beside(spot, h.plan.grid);
    h.place({ x: 9.5, z: 3.5 });
    h.p.brain.dispatch(9.5, 3.5);
    Object.assign(h.p.watcher.perception, { spotted: true, sees: true, tx: santa.x, tz: santa.z });
    h.p.update(DT, 0);
    expect(h.p.state).toBe('chase');
    let closest = Infinity;
    for (let t = 0; t < 8; t += DT) {
      h.frame(santa, spot);
      closest = Math.min(closest, gap(h.p, spot));
    }
    expect(['patrol', 'return']).toContain(h.p.state);
    expect(closest).toBeGreaterThan(RULES.crowdRadius);
  });
});

describe('a Santa who keeps peeking out', () => {
  it('cannot pin the parent to one spot (bot find: cottage hallway, kitchen table)', () => {
    const h = house('cottage_medium', 'r1_village:h5');
    const spot = h.plan.hides.find((x) => x.id === 'kitchen_table')!, santa = { x: 10.9, z: 10.5 };
    let calm = 0, out = false, same = 0, worst = 0, at = { x: h.p.x, z: h.p.z };
    for (let t = 0; t < 150; t += DT) {
      // Steps out after 1.5 s of peace, ducks back as soon as the parent stirs.
      calm = h.p.state === 'patrol' && !out ? calm + DT : 0;
      if (calm > 1.5) out = true;
      if (h.p.state !== 'patrol') out = false;
      h.frame(santa, out ? null : spot);
      if (Math.hypot(h.p.x - at.x, h.p.z - at.z) > 1) { same = 0; at = { x: h.p.x, z: h.p.z }; } else same += DT;
      worst = Math.max(worst, same);
    }
    expect(worst).toBeLessThan(20);
  });
});
