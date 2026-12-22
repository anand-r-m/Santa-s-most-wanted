import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadLevel } from '../world/levelLoader';
import { ElfRescueSystem, setGateClosed } from './elfRescue';
import { findPath } from '../world/pathfinding';
import {
  BOSS_HOHOHO_STUN_SECONDS,
  KRAMPUS_BARKS,
  MIN_BOSS_REACTION_SECONDS,
  PILLAR_STUN_SECONDS,
  bossPhaseForHp,
  effectiveWindup,
  movesForPhase,
} from './duel/krampusBoss';
import { parseDuels } from './duel/duelConfig';
import { DuelEnemyAi } from './duel/enemyAi';
import duelsJson from '../data/duels.json';
import { Progress } from '../core/progress';
import { freshSave } from '../core/save';
import regionsJson from '../data/regions.json';
import upgradesJson from '../data/upgrades.json';
import { parseRegions } from './regions';
import { parseUpgrades } from './upgrades';

const r4Raw = JSON.parse(readFileSync(resolve(__dirname, '../data/regions/r4_pole.json'), 'utf8'));
const level = loadLevel(r4Raw, 'r4_pole.json');

describe('Region 4 — North Pole HQ', () => {
  it('loads r4_pole.json with 5 elves (2 riddle-locked), bossGate, and 420 s dawn timer', () => {
    expect(level.northPole).toBe(true);
    expect(level.dawnSeconds).toBe(420);
    expect(level.elves).toHaveLength(5);
    expect(level.elves.filter((e) => e.lock === 'riddle')).toHaveLength(2);
    expect(level.bossGate).not.toBeNull();
  });

  it('the closed yard gate blocks the only way into the yard; opening it clears the way (BUGS.md B09)', () => {
    const l = loadLevel(r4Raw, 'r4_pole.json');
    const yard = l.bossGate!.yardTile;
    expect(findPath(l.grid, l.spawns.player, yard, 20000).length).toBeGreaterThan(0);
    setGateClosed(l, true);
    expect(findPath(l.grid, l.spawns.player, yard, 20000)).toHaveLength(0);
    for (const e of l.elves) expect(findPath(l.grid, l.spawns.player, e.tile, 20000).length, e.id).toBeGreaterThan(0);
    setGateClosed(l, false);
    expect(findPath(l.grid, l.spawns.player, yard, 20000).length).toBeGreaterThan(0);
  });

  it('rescues all 5 elves and opens the workshop yard gate', () => {
    const sys = new ElfRescueSystem(level.elves, 0.5);
    expect(sys.gateOpen).toBe(false);
    for (const e of level.elves) {
      if (e.lock === 'riddle') {
        expect(sys.startUntie(e.id)).toBe(false);
        sys.unlock(e.id);
      }
      expect(sys.startUntie(e.id)).toBe(true);
      const res = sys.update(0.6);
      expect(res?.elf.id).toBe(e.id);
    }
    expect(sys.count).toBe(5);
    expect(sys.gateOpen).toBe(true);
  });
});

describe('Krampus boss duel', () => {
  const cfg = parseDuels(duelsJson);
  const krampus = cfg.enemies.krampus!;

  it('has 60 HP, 3 phases, and phase-appropriate move pools', () => {
    expect(krampus).toBeDefined();
    expect(krampus.hp).toBe(60);
    expect(bossPhaseForHp(60, 60)).toBe(1);
    expect(bossPhaseForHp(41, 60)).toBe(1);
    expect(bossPhaseForHp(40, 60)).toBe(2);
    expect(bossPhaseForHp(21, 60)).toBe(2);
    expect(bossPhaseForHp(20, 60)).toBe(3);
    expect(movesForPhase(krampus.moves, 1)).toHaveLength(3);
    expect(movesForPhase(krampus.moves, 2)).toHaveLength(6);
    expect(movesForPhase(krampus.moves, 3)).toHaveLength(7);
  });

  it('guarantees >= 0.6 s reaction time on every move in every phase', () => {
    for (const phase of [1, 2, 3] as const) {
      for (const m of movesForPhase(krampus.moves, phase)) {
        expect(effectiveWindup(m, phase)).toBeGreaterThanOrEqual(MIN_BOSS_REACTION_SECONDS);
      }
    }
    expect(PILLAR_STUN_SECONDS).toBe(2.0);
    expect(BOSS_HOHOHO_STUN_SECONDS).toBe(1.2);
    expect(Object.keys(KRAMPUS_BARKS)).toHaveLength(6);
  });

  it('marks gameComplete and newGamePlus when r4_pole is completed', () => {
    const save = freshSave({} as never, ['ho_ho_ho']);
    const progress = new Progress(save, {
      regions: parseRegions(regionsJson),
      upgrades: parseUpgrades(upgradesJson),
      starters: ['ho_ho_ho'],
      allAbilities: ['ho_ho_ho'],
      write: () => {},
    });
    expect(progress.gameComplete).toBe(false);
    progress.completeRegion('r4_pole', 'nice');
    expect(progress.gameComplete).toBe(true);
    expect(progress.newGamePlus).toBe(true);
  });

  it('triggers pillar-stun when Krampus charges into the arena edge', () => {
    const ai = new DuelEnemyAi(krampus, 0, 0, { cx: 0, cz: 0, r: 6.5 }, () => 0.5);
    ai.bossPhase = 1;
    ai.x = 5.9;
    ai.z = 0;
    ai.dx = 1;
    ai.dz = 0;
    ai.move = krampus.moves.find((m) => m.id === 'bounty_charge')!;
    ai.state = 'active';
    ai.t = 0.2;
    const events = ai.update(0.05, { tx: 0, tz: 0, blind: false, speedMul: 1 });
    expect(events.some((e) => e.type === 'pillarStun')).toBe(true);
    expect(ai.state).toBe('stunned');
    expect(ai.stunLeft).toBe(PILLAR_STUN_SECONDS);
  });
});
