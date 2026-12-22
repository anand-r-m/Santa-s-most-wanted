import { describe, expect, it } from 'vitest';
import { loadLevel } from '../world/levelLoader';
import { canReachHouse, reachableTilesViaJumps, RooftopJumpSystem } from './rooftopJump';
import { findNearestAgent } from '../entities/enemies/drone';
import { reachFrom } from '../world/pathfinding';
import { createSearchlight, searchlightAngleRad, stepSearchlight } from './searchlight';
import { CatHazard, SmartSpeakerHazard } from './apartmentHazards';
import { parseDuels } from './duel/duelConfig';
import { DuelSim, NO_INPUT } from './duel/duelSim';
import { PlayerHealth } from './combat/health';
import { parseAbilities, parseCombat } from './combat/combatConfig';
import { V } from '../data/validate';
import r2Json from '../data/regions/r2_city.json';
import duelsJson from '../data/duels.json';
import playerJson from '../data/player.json';
import abilitiesJson from '../data/abilities.json';
import arrestJson from '../data/arrestCharges.json';
import lettersJson from '../data/letters.json';
import riddlesJson from '../data/riddles.json';
import apartmentJson from '../data/rooms/apartment.json';
import { parseRoom } from '../world/roomTemplate';

describe('M10 Region 2 — Big City Rooftops', () => {
  it('cannot trigger jump/zipline without standing on a jump point; landing emits noise', () => {
    const sys = new RooftopJumpSystem([
      { id: 'j1', from: [5, 5], to: [5, 10], kind: 'jump', duration: 0.5, arcHeight: 1.8, noise: 5, oneWay: false },
      { id: 'z1', from: [12, 5], to: [20, 5], kind: 'zipline', duration: 1.0, arcHeight: 2.4, noise: 3.5, oneWay: false },
    ]);
    // Far from any jump point -> rejected.
    expect(sys.tryStart(0, 0)).toBe(false);
    expect(sys.busy).toBe(false);

    // At jump point -> starts uninterruptible arc.
    expect(sys.tryStart(5.5, 5.5)).toBe(true);
    expect(sys.busy).toBe(true);
    // Cannot start another jump mid-air.
    expect(sys.tryStart(12.5, 5.5)).toBe(false);

    const mid = sys.update(0.25)!;
    expect(mid.landed).toBe(false);
    expect(mid.y).toBeGreaterThan(1.0);
    expect(mid.noise).toBeNull();

    const end = sys.update(0.3)!;
    expect(end.landed).toBe(true);
    expect(end.noise).not.toBeNull();
    expect(end.noise!.radius).toBe(5);
    expect(end.noise!.source).toBe('jump_land');
    expect(sys.busy).toBe(false);

    // Just landed: no instant bounce back off the pad; fine after the short cooldown.
    expect(sys.tryStart(12.5, 5.5)).toBe(false);
    sys.update(0.5);
    // Zipline works and emits zipline_land noise.
    expect(sys.tryStart(12.5, 5.5)).toBe(true);
    const zEnd = sys.update(1.2)!;
    expect(zEnd.landed).toBe(true);
    expect(zEnd.noise?.source).toBe('zipline_land');
    expect(zEnd.noise?.radius).toBe(3.5);
  });

  it('routes drone alerts to the nearest active chaser agent', () => {
    const picked = findNearestAgent(
      [
        { id: 'drone#1', active: true, kind: 'drone', x: 1, z: 1 },
        { id: 'kid#1', active: true, kind: 'streamer', x: 1.5, z: 1 },
        { id: 'agent#1', active: true, kind: 'chaser', x: 12, z: 10 },
        { id: 'guard#1', active: true, kind: 'chaser', x: 4, z: 4 },
        { id: 'dead#1', active: false, kind: 'chaser', x: 0.5, z: 0.5 },
      ],
      2,
      2,
    );
    expect(picked?.id).toBe('guard#1');
  });

  it('skips a closer chaser that cannot walk to the spot (another roof, BUGS.md B10)', () => {
    const agents = [
      { id: 'near#other-roof', active: true, kind: 'chaser', x: 3, z: 2 },
      { id: 'far#same-roof', active: true, kind: 'chaser', x: 9, z: 2 },
    ];
    expect(findNearestAgent(agents, 2, 2)?.id).toBe('near#other-roof');
    expect(findNearestAgent(agents, 2, 2, (a) => a.id.endsWith('same-roof'))?.id).toBe('far#same-roof');
    // On the real map, roofs are separate walk areas: not every jump-pad end is walkable from the spawn.
    const level = loadLevel(r2Json as unknown as Record<string, unknown>, 'r2_city.json');
    const reach = reachFrom(level.grid, level.spawns.player);
    expect(reach(level.spawns.player[0], level.spawns.player[1])).toBe(true);
    const ends = level.jumps.flatMap((j) => [j.from, j.to]);
    expect(ends.some(([x, z]) => !reach(x, z))).toBe(true);
  });

  it('every jump / zipline pad sits on a walkable tile (BUGS.md B13)', () => {
    const level = loadLevel(r2Json as unknown as Record<string, unknown>, 'r2_city.json');
    for (const j of level.jumps) {
      expect(level.grid.isSolid(j.from[0], j.from[1]), `${j.id}.from`).toBe(false);
      expect(level.grid.isSolid(j.to[0], j.to[1]), `${j.id}.to`).toBe(false);
    }
  });

  it('a following cat stops at walls (BUGS.md B14)', () => {
    const cat = new CatHazard(5.5, 5.5, undefined, (x) => x === 7);
    for (let i = 0; i < 200; i++) cat.update(1 / 30, cat.x + 1, 5.5, true); // Santa keeps a step ahead, east, behind the wall
    expect(cat.x).toBeLessThan(7);
  });

  it('sweeps searchlights in a fixed pattern and respects freeze + cooldown', () => {
    const def = { id: 'sl', tile: [10, 10] as [number, number], range: 10, angleDeg: 30, baseDeg: 180, sweepDeg: 60, speedHz: 0.25, phase: 0, wanted: 1 };
    const sl = createSearchlight(def);
    const a0 = searchlightAngleRad(def, 0);
    const a1 = searchlightAngleRad(def, 1);
    expect(a0).toBeCloseTo(Math.PI, 4);
    expect(a1).toBeCloseTo(((180 + 60) * Math.PI) / 180, 4);

    // Frozen searchlight does not rotate.
    stepSearchlight(sl, 1.0, 1.0, true, 8);
    expect(sl.facing).toBeCloseTo(a0, 5);

    // Unfrozen searchlight rotates.
    stepSearchlight(sl, 1.0, 2.0, false, 8);
    expect(sl.facing).toBeCloseTo(a1, 4);

    // Spotted edge fires once during cooldown.
    sl.watcher.perception.sees = true;
    sl.watcher.perception.spotted = true;
    expect(stepSearchlight(sl, 0.1, 3.0, false, 8)).toBe(true);
    expect(stepSearchlight(sl, 0.1, 4.0, false, 8)).toBe(false);
  });

  it('makes the apartment cat meow and follow Santa without alerting parent directly', () => {
    const cat = new CatHazard(5, 5);
    // Far away: no meow, not following.
    expect(cat.update(0.5, 20, 20, true)).toBeNull();
    expect(cat.following).toBe(false);

    // Close: triggers meow burst and begins following.
    const first = cat.update(0.1, 6.2, 5, true);
    expect(first?.source).toBe('cat_meow');
    expect(first!.radius).toBeGreaterThan(2);
    expect(cat.following).toBe(true);

    // Continues moving toward Santa and meowing on interval.
    const beforeX = cat.x;
    const second = cat.update(1.6, 10, 5, true);
    expect(cat.x).toBeGreaterThan(beforeX);
    expect(second?.source).toBe('cat_meow');
  });

  it('triggers the smart speaker on loud nearby noise only', () => {
    const sp = new SmartSpeakerHazard(8, 5);
    // Quiet noise -> ignored.
    expect(sp.hear({ x: 8, z: 5, radius: 1.0, source: 'walk' })).toBeNull();
    // Loud noise too far -> ignored.
    expect(sp.hear({ x: 25, z: 5, radius: 5.0, source: 'toy' })).toBeNull();
    // Loud noise in range -> announces SANTA DETECTED + big noise burst.
    const hit = sp.hear({ x: 9, z: 5, radius: 4.0, source: 'cat_meow' });
    expect(hit?.announce).toBe('SANTA DETECTED');
    expect(hit!.noise.radius).toBeGreaterThanOrEqual(10);
    expect(sp.alerted).toBe(true);
    // Cooldown prevents instant re-trigger.
    expect(sp.hear({ x: 9, z: 5, radius: 4.0, source: 'toy' })).toBeNull();
  });

  it('loads r2_city with 6 targets, 3 riddle locks, and all targets reachable via jump graph', () => {
    const lvl = loadLevel(r2Json as unknown as Record<string, unknown>, 'r2_city.json');
    const targets = lvl.houses.filter((h) => h.target);
    expect(targets.length).toBe(6);
    expect(targets.filter((h) => h.lock === 'riddle').length).toBe(3);
    expect(targets.every((h) => h.room === 'apartment')).toBe(true);
    expect(lvl.dawnSeconds).toBe(420);
    expect(lvl.jumps.some((j) => j.kind === 'jump')).toBe(true);
    expect(lvl.jumps.some((j) => j.kind === 'zipline')).toBe(true);

    const reachable = reachableTilesViaJumps(lvl.grid, lvl.jumps, lvl.spawns.player);
    for (const h of targets) {
      expect(canReachHouse(lvl.grid, reachable, h.tile, h.size), `house ${h.id} reachable`).toBe(true);
    }

    // Also validate apartment room template + new R2 content counts.
    const apt = parseRoom(apartmentJson as unknown as Record<string, unknown>, 'apartment.json');
    expect(apt.cats.length).toBeGreaterThanOrEqual(1);
    expect(apt.speakers.length).toBeGreaterThanOrEqual(1);
    expect(lettersJson.letters.filter((l) => l.region === 'r2').length).toBeGreaterThanOrEqual(7);
    expect(riddlesJson.riddles.length).toBeGreaterThanOrEqual(38);
    expect((arrestJson.types as Record<string, { charges: string[] }>).security_guard?.charges.length).toBe(5);
  });

  it('validates the rooftop security guard duel entry and arena theme', () => {
    const duels = parseDuels(duelsJson as unknown as Record<string, unknown>);
    const guard = duels.enemies.security_guard!;
    expect(guard.hp).toBe(14);
    expect(guard.title).toBe('Minimum wage, maximum commitment.');
    expect(duels.arenas.r2_city?.name).toBe('City Rooftop');

    const combat = parseCombat(new V('player.json'), (playerJson as unknown as { combat: Record<string, unknown> }).combat);
    const abilities = parseAbilities(abilitiesJson as unknown as Record<string, unknown>);
    const santa = { x: 2, z: 0, facing: 0, invulnerable: false, impulse: () => {} };
    const sim = new DuelSim({
      cfg: duels,
      def: guard,
      combat,
      abilities,
      santa,
      health: new PlayerHealth(5, 0.5),
      arena: { cx: 0, cz: 0, r: 6.5 },
      isSolid: () => false,
      rng: () => 0.5,
    });
    expect(sim.enemy.hp).toBe(14);
    sim.update(0.1, NO_INPUT);
    expect(sim.outcome).toBeNull();
  });
});
