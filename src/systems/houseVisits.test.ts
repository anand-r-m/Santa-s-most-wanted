/**
 * Balance: hundreds of simulated visits by a so-so player, with the real parent (brain, mover, senses) in the real R1 houses.
 * The player sees the parent's cone: waits when it covers the way ahead, goes for a hiding spot when noticed, walks when chased.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AssetRegistry } from '../core/assets/registry';
import { parseAssets } from '../core/assets/parse';
import { seededRng } from '../core/rng';
import { Enemy } from '../entities/enemies/enemy';
import { Mover } from '../entities/enemies/mover';
import { FACTORIES } from '../render/procedural';
import { ENEMIES } from '../scenes/exterior/stealthLoop';
import { ROOMS } from '../scenes/interior/rooms';
import { DetectionSystem, visibility } from '../world/detection';
import { loadLevel } from '../world/levelLoader';
import { nearestFree } from '../world/pathfinding';
import { pickTemplate, planRoom } from '../world/roomPlan';
import { difficultyEffects, tuneEnemies, type DifficultyId } from './difficulty';
import { hideSpotAt } from './hiding';
import { INTERIOR } from './interiorData';
import { Modifiers } from './modifiers';
import { FootstepNoise, ToyField } from './noise';
import assetsJson from '../data/assets.json';
import playerJson from '../data/player.json';

const level = loadLevel(JSON.parse(readFileSync(resolve(__dirname, '../data/regions/r1_village.json'), 'utf8')), 'r1_village.json');
const DT = 1 / 30, LIMIT = 180, VISITS = 60;
const TIPTOE = playerJson.runSpeed * INTERIOR.player.tiptoeFraction, WALK = playerJson.runSpeed * INTERIOR.player.walkFraction;
const assets = new AssetRegistry(parseAssets(assetsJson), FACTORIES, null);
type P = { x: number; z: number };

function visit(houseId: string, id: DifficultyId, n: number): { end: 'out' | 'caught' | 'slow'; seconds: number; where: string } {
  const h = level.houses.find((x) => x.id === houseId)! as { room?: string; easy?: boolean };
  const seed = `${level.id}:${houseId}`;
  const plan = planRoom(pickTemplate(ROOMS, h.room, seed, INTERIOR.defaultRoom), seed, h.easy ? INTERIOR.easy : undefined);
  const T = plan.template, grid = plan.grid, rng = seededRng(`${seed}:${id}:${n}`);
  const type = tuneEnemies(ENEMIES, new Modifiers(difficultyEffects(id))).types.parent!;
  const s0 = plan.patrol[0]!;
  const par = new Enemy({ id: 'parent#1', type, x: s0.x, z: s0.z, facing: 0, waypoints: plan.patrol, rng }, grid, assets, ENEMIES);
  const det = new DetectionSystem(grid, ENEMIES.detectionHz);
  det.add(par.watcher);
  const santa = new Mover(grid, T.spawn[0] + 0.5, T.spawn[1] + 0.5, 0.28, 0.3);
  const steps = new FootstepNoise(INTERIOR.noise), toys = new ToyField(plan.toys.map((t) => ({ id: t.id, x: t.x, z: t.z })), INTERIOR.noise.toy);
  /** The free tile to stand on for a thing that may itself be solid (the letter's table). */
  const beside = (p: P): P => {
    const f = nearestFree(grid, Math.floor(p.x), Math.floor(p.z))!;
    return { x: f[0] + 0.5, z: f[1] + 0.5 };
  };
  const things: P[] = [plan.letter, { x: T.tree.drop[0] + 0.5, z: T.tree.drop[1] + 0.5 }, { x: T.spawn[0] + 0.5, z: T.spawn[1] + 0.5 }];
  const goals = things.map(beside);
  const react = 0.25 + rng() * 0.6, look = 1.4 + rng() * 1.2, patience = 4 + rng() * 6;
  const known = new Set<string>();
  let goal = 0, busy = rng() * 4, held = 0, noticed = 0, hiding = 0;
  const w = par.watcher;
  const seen = (x: number, z: number) => visibility(grid, w.cfg.vision, w.cfg.awareness, w.pose, x, z, w.mods) > 0;
  for (let t = 0; t < LIMIT; t += DT) {
    const speedNow = Math.hypot(santa.vx, santa.vz);
    const lost = par.state !== 'chase' || !w.perception.sees;
    const spot = lost && speedNow <= TIPTOE * 1.08 ? hideSpotAt(plan.hides, santa.x, santa.z, INTERIOR.hide.range) : null;
    par.brain.indoor!.occupied = spot;
    const st = steps.update(DT, santa.x, santa.z, speedNow, false);
    if (st) det.noise(st);
    for (const toy of toys.update(DT, santa.x, santa.z)) {
      if (known.has(toy.id)) continue; // he walks around a toy that has squeaked once
      known.add(toy.id);
      det.noise(toys.noise(toy));
    }
    det.update(DT, { x: santa.x, z: santa.z, detectable: spot === null, decayMul: spot ? type.indoor!.hiddenDecayMul : 1 });
    par.update(DT, t);
    const gap = Math.hypot(par.x - santa.x, par.z - santa.z);
    if (!spot && par.canCatch && gap <= ENEMIES.catchRadius) return { end: 'caught', seconds: t, where: `goal ${goal} at ${santa.x.toFixed(1)},${santa.z.toFixed(1)} t ${t.toFixed(0)}` };

    // The player.
    let speed = TIPTOE, to: P = goals[goal]!;
    noticed = w.perception.sees && w.perception.awareness > 0.1 ? noticed + DT : 0;
    const chased = par.state === 'chase';
    if (noticed > react || (chased && hiding <= 0)) hiding = 25;
    if (hiding > 0) {
      hiding -= DT;
      if (spot) {
        speed = 0;
        if (!chased && par.state === 'patrol' && gap > 2.2 && w.perception.awareness < 0.05) hiding = 0;
      } else {
        const c = plan.hides.map((r) => {
          const f = nearestFree(grid, Math.floor((r.x0 + r.x1) / 2), Math.floor(r.z1), 2) ?? T.spawn;
          return { x: f[0] + 0.5, z: f[1] + 0.5 };
        }).sort((a, b) => Math.hypot(a.x - santa.x, a.z - santa.z) - 1.2 * Math.hypot(a.x - par.x, a.z - par.z) - (Math.hypot(b.x - santa.x, b.z - santa.z) - 1.2 * Math.hypot(b.x - par.x, b.z - par.z)));
        to = c[0]!;
        speed = chased && (w.perception.sees || Math.hypot(to.x - santa.x, to.z - santa.z) > 1.5) ? WALK : TIPTOE;
      }
    } else if (busy > 0) {
      busy -= DT;
      speed = 0;
    } else {
      const l = Math.hypot(santa.vx, santa.vz);
      const dx = l > 0.1 ? santa.vx / l : (to.x - santa.x) / (Math.hypot(to.x - santa.x, to.z - santa.z) || 1), dz = l > 0.1 ? santa.vz / l : (to.z - santa.z) / (Math.hypot(to.x - santa.x, to.z - santa.z) || 1);
      const ahead = seen(santa.x + dx * look, santa.z + dz * look) || (gap < look + 0.6 && (par.x - santa.x) * dx + (par.z - santa.z) * dz > 0);
      if (ahead && held < patience) {
        held += DT;
        speed = 0;
      } else if (!ahead) held = Math.max(0, held - DT);
      if (Math.hypot(things[goal]!.x - santa.x, things[goal]!.z - santa.z) < INTERIOR.interact.range * 0.95 || Math.hypot(to.x - santa.x, to.z - santa.z) < 0.25) {
        busy = 0.5 + rng(); // the letter and the picker freeze the world; only finding the button takes time
        if (++goal === goals.length) return { end: 'out', seconds: t, where: '' };
      }
    }
    santa.setGoal(to);
    santa.update(DT, speed);
  }
  return { end: 'slow', seconds: LIMIT, where: `goal ${goal} santa ${santa.x.toFixed(1)},${santa.z.toFixed(1)} parent ${par.x.toFixed(1)},${par.z.toFixed(1)} ${par.state}` };
}

/** Lowest share of visits that must end with the gift delivered and no arrest. SHOW=1 prints every house, Hard included. */
const FLOOR: Partial<Record<DifficultyId, number>> = { easy: 0.95, normal: 0.6 };

describe('visits to the R1 houses', () => {
  for (const id of (process.env.SHOW ? ['easy', 'normal', 'hard'] : ['easy', 'normal']) as DifficultyId[]) {
    it(`${id}: a so-so player usually gets out with the gift delivered`, () => {
      for (const h of level.houses.filter((x) => x.target)) {
        const r = Array.from({ length: VISITS }, (_, n) => visit(h.id, id, n));
        const out = r.filter((x) => x.end === 'out');
        if (process.env.SHOW) {
          const secs = out.reduce((s, x) => s + x.seconds, 0) / Math.max(1, out.length);
          console.log(`${id} ${h.id}: out ${Math.round((100 * out.length) / VISITS)}% in ${secs.toFixed(0)}s · ${r.filter((x) => x.end !== 'out').slice(0, 3).map((x) => `${x.end} ${x.where}`).join(' | ')}`);
        }
        expect(out.length / VISITS, `${id} ${h.id}`).toBeGreaterThanOrEqual(FLOOR[id] ?? 0);
      }
    }, 30_000); // hundreds of simulated visits: slow on a busy machine
  }
});
