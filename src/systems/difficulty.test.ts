/** Difficulty: the table applies through the modifiers, Hard = the raw data, and the Normal / Easy targets hold (route time, time to be spotted, duels). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel, type Level } from '../world/levelLoader';
import { findPath, type Tile } from '../world/pathfinding';
import { Awareness, visibility } from '../world/detection';
import { Grid } from '../world/grid';
import { ROOMS } from '../scenes/interior/rooms';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import { DIFFICULTY, DIFFICULTY_IDS, difficultyEffects, tuneDuel, tuneEnemies, type DifficultyId } from './difficulty';
import { parseDuels } from './duel/duelConfig';
import { INTERIOR } from './interiorData';
import { Modifiers } from './modifiers';
import { estimateRoute, parseBalance, pathLength } from './routeEstimate';
import balanceJson from '../data/balance.json';
import deliveryJson from '../data/delivery.json';
import duelsJson from '../data/duels.json';
import playerJson from '../data/player.json';

const DUELS = parseDuels(duelsJson);
const B = parseBalance(balanceJson);
const mods = (id: DifficultyId) => new Modifiers(difficultyEffects(id));
const load = (f: string) => loadLevel(JSON.parse(readFileSync(resolve(__dirname, `../data/regions/${f}.json`), 'utf8')), f);
const REGIONS = ['r1_village', 'r2_city', 'r3_kerala', 'r4_pole'].map(load);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** R4 has no houses: spawn → every elf (best order) → the gate, plus riddles and waits. */
function elfRoute(level: Level): number {
  const gate = level.bossGate!.tile as Tile;
  const len = (a: Tile, b: Tile) => pathLength(findPath(level.grid, a, b, 20000));
  let best = Infinity;
  const rec = (at: Tile, sum: number, left: typeof level.elves) => {
    if (sum >= best) return;
    if (left.length === 0) return void (best = Math.min(best, sum + len(at, [gate[0], gate[1] + 1])));
    for (const e of left) rec(e.tile, sum + len(at, e.tile), left.filter((x) => x !== e));
  };
  rec(level.spawns.player, 0, level.elves);
  return (best * B.pathWiggle) / (playerJson.runSpeed * B.exteriorSpeedFactor) + level.elves.reduce((s, e) => s + B.waitSecondsPerHouse + (e.lock === 'riddle' ? B.riddleSeconds : 0), 0);
}
const routeSeconds = (l: Level) => (l.elves.length ? elfRoute(l) : estimateRoute({ level: l, rooms: ROOMS, interior: INTERIOR, balance: B, runSpeed: playerJson.runSpeed, walkSpeed: playerJson.walkSpeed, interactRange: (deliveryJson as { interact: { range: number } }).interact.range }).seconds);

/** Seconds a tax agent needs to spot a Santa standing in the middle of its cone at `d` metres. */
function spotSeconds(id: DifficultyId, d: number): number {
  const t = tuneEnemies(ENEMIES, mods(id)).types.tax_agent!;
  const a = new Awareness(t.awareness);
  const v = visibility(new Grid(20, 20), t.vision, t.awareness, { x: 2, z: 10, facing: Math.PI / 2 }, 2 + d, 10);
  if (v <= 0) return Infinity;
  let s = 0;
  while (!a.spotted && s < 60) { a.update(0.1, v); s += 0.1; }
  return s;
}

describe('difficulty', () => {
  it('Hard is the raw data', () => {
    expect(difficultyEffects('hard')).toEqual([]);
    expect(tuneEnemies(ENEMIES, mods('hard'))).toEqual(ENEMIES);
    expect(tuneDuel(DUELS.enemies.tax_agent!, mods('hard'))).toEqual(DUELS.enemies.tax_agent);
  });

  it('the asked-for duel and stealth numbers', () => {
    const base = DUELS.enemies.tax_agent!, e = tuneDuel(base, mods('easy')), n = tuneDuel(base, mods('normal'));
    expect([e.hp, n.hp, base.hp]).toEqual([6, 10, 12]);
    base.moves.forEach((m, i) => {
      expect(e.moves[i]!.windup).toBeCloseTo(m.windup * 1.6);
      expect(n.moves[i]!.windup).toBeCloseTo(m.windup * 1.15);
      expect(e.moves[i]!.damage).toBe(m.damage === 0 ? 0 : Math.max(1, Math.round(m.damage / 2)));
      expect(n.moves[i]!.damage).toBe(m.damage);
    });
    expect(mods('easy').getInt('health.max', 5)).toBe(6);
    const a = tuneEnemies(ENEMIES, mods('normal')).types.tax_agent!, raw = ENEMIES.types.tax_agent!;
    expect(a.vision.range).toBeCloseTo(raw.vision.range * 0.925);
    expect(a.awareness.buildPerSecond).toBeCloseTo(raw.awareness.buildPerSecond * 0.825);
  });

  it('every knob gets harder (or stays) from Easy to Normal to Hard', () => {
    const lowerIsEasier = ['vision.range', 'vision.angle', 'awareness.build', 'enemy.patrol', 'enemy.chase', 'wanted.gain', 'reinforce.count', 'wake.fill', 'wake.hearing', 'parent.vision', 'parent.chase', 'parent.build', 'duel.enemyHp', 'duel.enemyDamage'] as const;
    const higherIsEasier = ['awareness.decay', 'wanted.decay', 'dawn.seconds', 'riddle.seconds', 'health.max', 'duel.windup', 'spirit.gain', 'spirit.start'] as const;
    const of = (s: (typeof lowerIsEasier)[number] | (typeof higherIsEasier)[number]) => DIFFICULTY_IDS.map((id) => mods(id).get(s, 1));
    for (const s of lowerIsEasier) { const [e, n, h] = of(s); expect(e! <= n! && n! <= h!, s).toBe(true); }
    for (const s of higherIsEasier) { const [e, n, h] = of(s); expect(e! >= n! && n! >= h!, s).toBe(true); }
  });

  it('Santa outruns every chasing agent on Easy and Normal', () => {
    for (const id of ['easy', 'normal'] as const) for (const t of Object.values(tuneEnemies(ENEMIES, mods(id)).types)) expect(t.speed.chase, `${id} ${t.id}`).toBeLessThan(playerJson.runSpeed * 0.85);
  });

  it('the parent: Easy is slower than a tiptoeing Santa, Normal still slower than a walking one', () => {
    const chase = (id: DifficultyId) => tuneEnemies(ENEMIES, mods(id)).types.parent!.speed.chase;
    expect(chase('easy')).toBeLessThan(playerJson.runSpeed * INTERIOR.player.tiptoeFraction);
    expect(chase('normal')).toBeLessThan(playerJson.runSpeed * INTERIOR.player.walkFraction * 0.95);
  });

  it('prints the route times; a careful first run leaves room for mistakes', () => {
    const rows: string[] = [];
    for (const l of REGIONS) {
      const need = routeSeconds(l);
      const night = Object.fromEntries(DIFFICULTY_IDS.map((id) => [id, Math.round(mods(id).get('dawn.seconds', l.dawnSeconds))])) as Record<DifficultyId, number>;
      rows.push(`${l.id.padEnd(11)} route ${mmss(need)} · ` + DIFFICULTY_IDS.map((id) => `${id} night ${mmss(night[id])}, spare ${mmss(night[id] - need)}`).join(' · '));
      if (l.elves.length) continue;
      expect(night.easy - need, `${l.id} easy spare`).toBeGreaterThanOrEqual(120);
      expect(night.normal - need, `${l.id} normal spare`).toBeGreaterThanOrEqual(75);
    }
    const spot = DIFFICULTY_IDS.map((id) => `${id} ${[2, 4, 5.5].map((d) => `${d} m ${spotSeconds(id, d).toFixed(1)}s`).join(', ')}`);
    console.log(`Route estimates (careful first-time player)\n${rows.join('\n')}\nTax agent, seconds in the middle of the cone until spotted\n${spot.join('\n')}`);
    expect(DIFFICULTY.default).toBe('normal');
  });
});
