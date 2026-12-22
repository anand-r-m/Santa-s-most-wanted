import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel } from '../world/levelLoader';
import { findPath } from '../world/pathfinding';
import { Grid } from '../world/grid';
import { DetectionSystem, makeWatcher } from '../world/detection';
import { awarenessLightMultiplier, inLightPool } from './lightShadow';
import { carolNoiseMultiplier, createCarolTeam, isHiddenInCarolTeam, stepCarolTeam } from './carolTeam';
import { boardFerry, createFerry, nearFerryJetty, stepFerry } from './ferryBoat';
import { auntyEffect } from './aunty';
import { createGrandpaWake, GRANDPA_WAKE_CFG, grandpaTalkWake } from './grandpaWake';
import { WakeMeter } from './wakeMeter';
import { dialoguesInPool } from './dialogue';
import { approachTiles, estimateRoute, parseBalance } from './routeEstimate';
import { ROOMS } from '../scenes/interior/rooms';
import { INTERIOR } from './interiorData';
import playerJson from '../data/player.json';
import deliveryJson from '../data/delivery.json';
import balanceJson from '../data/balance.json';
import arrestJson from '../data/arrestCharges.json';
import lettersJson from '../data/letters.json';
import riddlesJson from '../data/riddles.json';

const level = loadLevel(
  JSON.parse(readFileSync(resolve(__dirname, '../data/regions/r3_kerala.json'), 'utf8')),
  'r3_kerala.json',
);
const RANGE = (deliveryJson as { interact: { range: number } }).interact.range;

describe('R3 Kerala light & shadow multiplier', () => {
  it('returns 1.5 inside a light pool, 0.6 in shadow, and 1 when disabled', () => {
    const cfg = level.lightShadow;
    expect(cfg.enabled).toBe(true);
    const pool = cfg.pools[0]!;
    expect(inLightPool(cfg.pools, pool.x, pool.z)).toBe(true);
    expect(awarenessLightMultiplier(cfg, pool.x, pool.z)).toBe(1.5);
    expect(awarenessLightMultiplier(cfg, 0.5, 0.5)).toBe(0.6);
    expect(awarenessLightMultiplier({ ...cfg, enabled: false }, pool.x, pool.z)).toBe(1);
  });

  it('scales DetectionSystem awareness build rate by lightMul', () => {
    const g = new Grid(20, 20);
    const wCfg = {
      vision: { range: 10, angleDeg: 90, nearRadius: 0 },
      awareness: { buildPerSecond: 1, decayPerSecond: 0, edgeFactor: 1, farFactor: 1, nearFactor: 0, releaseAt: 0.2, noiseBump: 0 },
      hearing: { radius: 0 },
    };
    const dLit = new DetectionSystem(g, 10);
    const wLit = dLit.add(makeWatcher(wCfg, { x: 2, z: 5, facing: Math.PI / 2 }));
    dLit.tick(0.2, { x: 5, z: 5, detectable: true, lightMul: 1.5 });

    const dShad = new DetectionSystem(g, 10);
    const wShad = dShad.add(makeWatcher(wCfg, { x: 2, z: 5, facing: Math.PI / 2 }));
    dShad.tick(0.2, { x: 5, z: 5, detectable: true, lightMul: 0.6 });

    expect(wLit.awareness.value).toBeCloseTo(0.3, 4);
    expect(wShad.awareness.value).toBeCloseTo(0.12, 4);
    expect(wLit.awareness.value / wShad.awareness.value).toBeCloseTo(2.5, 3);
  });
});

describe('R3 Kerala carol teams', () => {
  it('masks noise to 0.2× near team and hides Santa inside the group', () => {
    const team = createCarolTeam({
      id: 't1',
      route: [[2, 2], [8, 2]],
      speed: 1.2,
      maskRadius: 3.6,
      hideRadius: 1.5,
      noiseFactor: 0.2,
      drumInterval: 0.8,
    });
    expect(isHiddenInCarolTeam([team], team.x + 0.5, team.z)).toBe(true);
    expect(carolNoiseMultiplier([team], team.x + 2.5, team.z)).toBe(0.2);
    expect(isHiddenInCarolTeam([team], team.x + 2.5, team.z)).toBe(false);
    expect(carolNoiseMultiplier([team], team.x + 8, team.z)).toBe(1);
  });

  it('moves along route and triggers drumbeat SFX hook unless frozen', () => {
    const team = createCarolTeam({
      id: 't2',
      route: [[0, 0], [10, 0]],
      speed: 2,
      maskRadius: 3,
      hideRadius: 1,
      noiseFactor: 0.2,
      drumInterval: 0.5,
    });
    const x0 = team.x;
    const frozen = stepCarolTeam(team, 0.6, true);
    expect(frozen.drumBeat).toBe(false);
    expect(team.x).toBe(x0);

    const moved = stepCarolTeam(team, 0.6, false);
    expect(moved.drumBeat).toBe(true);
    expect(team.x).toBeGreaterThan(x0);
  });
});

describe('R3 Kerala ferry ride exposure', () => {
  it('boards near either jetty, stays exposed during the ~4s glide, and arrives opposite', () => {
    const f = createFerry({ id: 'fw', from: [8, 12], to: [8, 17], duration: 4.0 });
    expect(nearFerryJetty(f, 8.5, 12.5)).toBe('from');
    boardFerry(f, 'from');
    const mid = stepFerry(f, 2.0);
    expect(mid.exposed).toBe(true);
    expect(mid.arrived).toBe(false);
    expect(mid.z).toBeGreaterThan(12.5);
    expect(mid.z).toBeLessThan(17.5);
    const end = stepFerry(f, 2.1);
    expect(end.arrived).toBe(true);
    expect(end.exposed).toBe(false);
    expect(f.dockedAt).toBe('to');
    expect(end.z).toBeCloseTo(17.5, 3);
  });
});

describe('R3 Kerala Aunty dialogue outcomes', () => {
  it('has 6 Aunty dialogues with 3 answers each', () => {
    const pool = dialoguesInPool('aunty');
    expect(pool.length).toBe(6);
    for (const d of pool) {
      expect(d.choices).toHaveLength(3);
      const outs = new Set(d.choices.map((c) => c.outcome));
      expect(outs).toEqual(new Set(['success', 'okay', 'fail']));
    }
  });

  it('maps outcomes to plum cake heal, 10s dawn cost, or noise + Wanted +2', () => {
    expect(auntyEffect('success')).toMatchObject({ heal: 1, dawnPenalty: 0, noiseRadius: 0, wanted: 0 });
    expect(auntyEffect('okay')).toMatchObject({ heal: 0, dawnPenalty: 10, noiseRadius: 0, wanted: 0 });
    expect(auntyEffect('fail')).toMatchObject({ heal: 0, dawnPenalty: 0, noiseRadius: 14, wanted: 2 });
  });
});

describe('R3 Kerala Grandfather wake meter', () => {
  it('has a smaller hearing radius than the kid and fills faster', () => {
    const kid = new WakeMeter(INTERIOR.wake, 5, 5);
    const grandpa = createGrandpaWake(5, 5);
    expect(GRANDPA_WAKE_CFG.hearing).toBeLessThan(INTERIOR.wake.hearing);

    // Close noise: Grandpa fills significantly faster than the kid.
    kid.hear({ x: 5.5, z: 5, radius: 2.0, source: 'run' });
    grandpa.hear({ x: 5.5, z: 5, radius: 2.0, source: 'run' });
    expect(grandpa.value).toBeGreaterThan(kid.value);

    // Edge noise outside Grandpa's smaller hearing radius: kid hears it, Grandpa doesn't.
    const dist = GRANDPA_WAKE_CFG.hearing + 1.0 + 0.3;
    const k2 = new WakeMeter(INTERIOR.wake, 0, 0);
    const g2 = createGrandpaWake(0, 0);
    k2.hear({ x: dist, z: 0, radius: 1.0, source: 'walk' });
    g2.hear({ x: dist, z: 0, radius: 1.0, source: 'walk' });
    expect(k2.value).toBeGreaterThan(0);
    expect(g2.value).toBe(0);

    expect(grandpaTalkWake('success').wanted).toBe(0);
    expect(grandpaTalkWake('fail').wanted).toBe(2);
  });
});

describe('R3 Kerala level, reachability, content & route estimate', () => {
  const targets = level.houses.filter((h) => h.target);
  const [sx, sz] = level.spawns.player;

  it('has 6 targets (3 riddle locks), all using kerala_home and reachable across canals', () => {
    expect(targets).toHaveLength(6);
    expect(targets.filter((h) => h.lock === 'riddle')).toHaveLength(3);
    expect(level.dawnSeconds).toBe(420);
    for (const h of targets) {
      expect(h.room).toBe('kerala_home');
      const approaches = approachTiles(level, h.id, RANGE);
      expect(approaches.length, `${h.id} approaches`).toBeGreaterThan(0);
      const reachable = approaches.some((t) => findPath(level.grid, [sx, sz], t, 20000).length > 0);
      expect(reachable, `${h.id} reachable from spawn`).toBe(true);
    }
  });

  it('the tourist houseboat does not start within camera range of the spawn (BUGS.md B08)', () => {
    const raw = JSON.parse(readFileSync(resolve(__dirname, '../data/regions/r3_kerala.json'), 'utf8')) as { houseboats: { route: number[][]; range: number }[] };
    for (const b of raw.houseboats) {
      const [bx, bz] = b.route[0]!;
      expect(Math.hypot(bx! - sx, bz! - sz)).toBeGreaterThan(b.range * 2);
    }
  });

  it('has elite_agent arrest charges, 7+ r3 letters, and Kerala riddles', () => {
    const elite = (arrestJson as { types: Record<string, { charges: string[] }> }).types.elite_agent;
    expect(elite?.charges.length).toBeGreaterThanOrEqual(5);
    const r3Letters = (lettersJson as { letters: { region: string }[] }).letters.filter((l) => l.region === 'r3');
    expect(r3Letters.length).toBeGreaterThanOrEqual(7);
    const rIds = new Set((riddlesJson as { riddles: { id: string }[] }).riddles.map((r) => r.id));
    for (const id of ['nakshatram', 'appam', 'backwaters', 'monsoon', 'vallam', 'plum_cake', 'coconut', 'carol_drum']) {
      expect(rIds.has(id)).toBe(true);
    }
  });

  it('prints the R3 route-time estimate', () => {
    const B = parseBalance(balanceJson);
    const est = estimateRoute({
      level,
      rooms: ROOMS,
      interior: INTERIOR,
      balance: B,
      runSpeed: playerJson.runSpeed,
      walkSpeed: playerJson.walkSpeed,
      interactRange: RANGE,
    });
    const m = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    console.log(
      `R3 route estimate: ${m(est.seconds)} of ${m(level.dawnSeconds)} (${(est.fraction * 100).toFixed(0)}%)\n` +
      est.legs.map((l) => `  ${l.id}: walk ${l.walk.toFixed(0)}s + inside ${l.interior.toFixed(0)}s`).join('\n'),
    );
    expect(est.order).toHaveLength(6);
  });
});
