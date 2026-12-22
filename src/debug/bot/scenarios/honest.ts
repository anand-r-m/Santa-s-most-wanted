/**
 * Balance check, not a pass / fail test: one honest night in Region 1 per difficulty. No set-up shortcuts (nobody is frozen, blinded or
 * weakened): a so-so player who waits for cones to pass, dodges about half of the attacks and gets one riddle in four wrong.
 * Run with `--only honest-easy,honest-normal,honest-hard`; the result line says how many gifts were delivered.
 */
import type { DifficultyId } from '../../../systems/difficulty';
import { findPath, nearestFree, smoothPath } from '../../../world/pathfinding';
import { visibility } from '../../../world/detection';
import type { Scenario } from '../types';
import type { Driver } from '../driver';
import { playFromHome } from '../flows';

const MODAL = '.letter-layer.on, .gift-layer.on, .riddle-layer.on, .dialogue-layer.on, .house-card-ok';
const over = (d: Driver): boolean => d.flowName !== 'region' || !!d.find('.arrest-screen') || !!d.find('.region-card.fail');

/** Walk to a point; hold still (up to 6 s) while the next two metres are in somebody's cone and this spot isn't. */
async function sneakTo(d: Driver, x: number, z: number, stop: () => boolean): Promise<void> {
  const scene = d.scenes().join();
  const t = d.stopwatch();
  let path: [number, number][] = [], repath = 0, held = 0, last = 0;
  try {
    while (!stop() && !over(d) && d.scenes().join() === scene && !d.find(MODAL) && t() < 25000) {
      const inside = d.interior;
      if (inside && inside.stealth.parent.watcher.perception.sees && inside.stealth.parent.watcher.perception.awareness > 0.12) return await hide(d);
      const p = inside?.player ?? d.exterior!.player, grid = inside?.plan.grid ?? d.exterior!.level.grid;
      if (Math.hypot(x - p.x, z - p.z) < 0.15) return;
      const now = t(), dt = now - last;
      last = now;
      if (now >= repath) {
        repath = now + 700;
        const a = nearestFree(grid, Math.floor(p.x), Math.floor(p.z)), b = nearestFree(grid, Math.floor(x), Math.floor(z));
        path = a && b ? smoothPath(grid, findPath(grid, a, b), 0.3).slice(1) : [];
      }
      while (path.length > 1 && Math.hypot(path[0]![0] - p.x, path[0]![1] - p.z) < 0.3) path.shift();
      // The last waypoint is the free tile beside the thing: aiming at a solid table cuts the doorway corner.
      const wp = path[0] ?? ([x, z] as const);
      const l = Math.hypot(wp[0] - p.x, wp[1] - p.z) || 1;
      const watchers = inside ? [inside.stealth.parent.watcher] : d.exterior!.stealth.enemies.filter((e) => e.active).map((e) => e.watcher);
      const seen = (px: number, pz: number) => watchers.some((w) => w.enabled && visibility(grid, w.cfg.vision, w.cfg.awareness, w.pose, px, pz, w.mods) > 0);
      const ahead = seen(p.x + ((wp[0] - p.x) / l) * 2, p.z + ((wp[1] - p.z) / l) * 2);
      if (ahead && !seen(p.x, p.z) && held < 6000) {
        held += dt;
        d.stop();
      } else {
        if (!ahead) held = 0;
        d.steer(wp[0], wp[1], inside ? 0.7 : 1); // indoors: tiptoe
      }
      await d.frame();
    }
  } finally {
    d.stop();
  }
}

/** The parent has noticed him: get to a hiding spot (walking if chased, tiptoeing otherwise) and sit there until he has left. */
async function hide(d: Driver): Promise<void> {
  const i = d.interior!, p = i.player, par = i.stealth.parent, w = par.watcher, grid = i.plan.grid;
  const badge = () => d.find('.gait-badge')?.dataset.gait === 'walk';
  const gait = (walk: boolean) => { if (!d.touch && badge() !== walk) { d.keyDown('KeyC'); d.keyUp('KeyC'); } };
  const t = d.stopwatch();
  let path: [number, number][] = [], repath = 0;
  while (d.interior && !over(d) && !d.find(MODAL) && t() < 20000) {
    const chased = par.state === 'chase', now = t();
    if (i.stealth.hiddenIn === null) {
      if (now >= repath) {
        repath = now + 500;
        // The spot that is close to him and far from the parent.
        const spot = i.plan.hides.map((h) => {
          const x = Math.min(h.x1 + 0.4, Math.max(h.x0 - 0.4, p.x)), z = Math.min(h.z1 + 0.4, Math.max(h.z0 - 0.4, p.z));
          return { x, z, cost: Math.hypot(x - p.x, z - p.z) - (chased ? 1.5 : 0.5) * Math.hypot(x - par.x, z - par.z) };
        }).sort((a, b) => a.cost - b.cost)[0]!;
        const a = nearestFree(grid, Math.floor(p.x), Math.floor(p.z)), b = nearestFree(grid, Math.floor(spot.x), Math.floor(spot.z));
        path = [...(a && b ? smoothPath(grid, findPath(grid, a, b), 0.3).slice(1, -1) : []), [spot.x, spot.z]];
      }
      while (path.length > 1 && Math.hypot(path[0]![0] - p.x, path[0]![1] - p.z) < 0.3) path.shift();
      const near = Math.hypot(path[path.length - 1]![0] - p.x, path[path.length - 1]![1] - p.z) < 1;
      const walk = chased && !(near && !w.perception.sees);
      gait(walk);
      d.steer(path[0]![0], path[0]![1], walk ? 1 : 0.7);
    } else {
      d.stop();
      gait(false);
      if (w.perception.awareness < 0.05 && Math.hypot(par.x - p.x, par.z - p.z) > 2.5 && now > 1500) break;
    }
    await d.frame();
  }
  d.stop();
  gait(false);
}

/** Fight with a coin-flip dodge; uses the super when it is ready. */
async function duel(d: Driver): Promise<void> {
  let next = 0, decided: unknown = null, dodge = false;
  const t = d.stopwatch();
  while (d.duel && d.duel.phase !== 'end' && !over(d)) {
    const now = t(), s = d.duel.state, p = d.duel.player, ai = s.ai;
    if (d.duel.phase === 'fight') {
      const dist = Math.hypot(ai.x - p.x, ai.z - p.z);
      if (ai.state === 'windup' && ai.move && decided !== ai.move) {
        decided = ai.move;
        dodge = Math.random() < 0.5;
      }
      if (ai.state === 'pause') decided = null;
      if (dodge && ai.state === 'windup' && ai.windupProgress > 0.88) {
        dodge = false;
        d.steer(p.x + (ai.z - p.z), p.z - (ai.x - p.x));
        await d.tap('dash', 30).catch(() => undefined);
      } else if (dist > s.o.def.radius + 0.9) d.steer(ai.x, ai.z);
      else d.stop();
      if (now >= next) {
        next = now + 330;
        await d.tap(((s as unknown as { spirit?: { ready?: boolean } }).spirit?.ready ? 'super' : 'attack'), 30).catch(() => undefined);
      }
    }
    await d.frame();
  }
  d.stop();
}

async function modal(d: Driver): Promise<void> {
  const tap = (s: string) => d.click(s, 1500).catch(() => undefined);
  if (d.find('.house-card-ok')) { await d.wait(3000); await tap('.house-card-ok'); }
  else if (d.find('.letter-layer.on')) { await d.wait(4000); if (d.touch) await tap('.letter-card'); else await d.press('KeyE'); }
  else if (d.find('.riddle-layer.on')) { await d.wait(6000); await tap(Math.random() < 0.75 ? '.rid-answer[data-correct="1"]' : '.rid-answer'); await d.wait(1500); }
  else if (d.find('.gift-layer.on')) { await d.wait(2500); await tap('.gp-gift'); await tap('.gp-place'); }
  else if (d.find('.dlg-choice')) { await d.wait(2000); await tap('.dlg-choice'); }
  else if (d.touch) await tap('.dlg-line');
  else await d.press('KeyE');
  await d.wait(200);
}

const night = (difficulty: DifficultyId): Scenario => ({
  id: `honest-${difficulty}`,
  name: `one honest night in Region 1 on ${difficulty}`,
  extra: true,
  async run(d) {
    d.step('play');
    d.g.bus.emit('settings:changed', { difficulty });
    await playFromHome(d);
    const start = d.dawn()!;
    let duels = 0, spotted = 0;
    const story: string[] = [];
    const at = () => `${Math.round(start - (d.dawn() ?? 0))}s`;
    const offs = [d.g.bus.on('duel:start', () => duels++), d.g.bus.on('player:spotted', ({ enemyType }) => { spotted++; story.push(`${at()} spotted by ${enemyType}${d.interior ? ` in a ${(d.interior.plan as unknown as { template: { id: string } }).template.id} at ${d.interior.player.x.toFixed(1)},${d.interior.player.z.toFixed(1)} (parent ${d.interior.stealth.parent.x.toFixed(1)},${d.interior.stealth.parent.z.toFixed(1)}, letter ${d.interior.flow.letterRead}, gift ${d.interior.flow.giftPlaced})` : ''}`); }),
      d.g.bus.on('duel:end', ({ outcome }) => story.push(`${at()} duel ${outcome}, ${d.cookies()} cookies`)),
      d.g.bus.on('interior:exit', ({ houseId }) => story.push(`${at()} out of ${houseId}`))];
    const state = d.exterior!.region.system.state;
    let left = start, last = '', insideAt = start;
    const trace: string[] = [];
    d.step('the night');
    try {
      while (!over(d)) {
        left = d.dawn() ?? left;
        const b = d.interior ?? d.exterior;
        // Two minutes in one house: stop and tell what was going on.
        if (!d.interior) insideAt = left;
        else if (insideAt - left > 90) { d.note = `STALLED in a house: ${trace.slice(-30).join(' | ')} · ${story.join('; ')}`; throw new Error(d.note); }
        else if (insideAt - left > trace.length * 0.5 + 60) {
          const i = d.interior, pr = i.stealth.parent;
          trace.push(`${left.toFixed(1)}: ${i.player.x.toFixed(1)},${i.player.z.toFixed(1)} ${i.flow.phase} spot ${i.spots.spot} hidden ${i.stealth.hiddenIn} parent ${pr.state} ${pr.x.toFixed(1)},${pr.z.toFixed(1)} aw ${pr.watcher.perception.awareness.toFixed(2)} letter ${i.flow.letterRead} gift ${i.flow.giftPlaced} modal ${!!d.find(MODAL)} pauses ${d.pauses().join()} speed ${i.player.motion.speed.toFixed(1)}`);
        }
        if (b) last = `${d.interior ? 'inside' : 'outside'} at ${b.player.x.toFixed(1)},${b.player.z.toFixed(1)}`;
        if (d.find(MODAL)) await modal(d);
        else if (d.on('duel')) await duel(d);
        else if (d.on('interior') && d.interior) {
          const i = d.interior, f = i.flow;
          const [spot, p] = !f.letterRead ? (['letter', i.plan.letter] as const) : !f.giftPlaced ? (['gift', i.built.drop] as const) : (['exit', i.spawn] as const);
          if (f.phase === 'sneak' || f.phase === 'ready') await sneakTo(d, p.x, p.z, () => i.spots.spot === spot);
          if (i.spots.spot === spot) { await d.tap('interact').catch(() => undefined); await d.wait(300); }
        } else if (d.on('exterior') && !d.exterior!.stealth.locked) {
          const ext = d.exterior!, pl = ext.player, sys = ext.region.system;
          const dist = (h: { tile: [number, number] }) => Math.hypot(h.tile[0] - pl.x, h.tile[1] - pl.z);
          const goal = ext.level.houses.filter((h) => h.target && state.get(h.id) === 'pending').sort((a, b) => dist(a) - dist(b))[0];
          if (goal) {
            const ready = () => sys.target?.id === goal.id;
            await sneakTo(d, goal.tile[0] + goal.chimney[0] + 0.5, goal.tile[1] + goal.chimney[1] + 0.5, ready);
            if (ready()) { await d.tap('interact').catch(() => undefined); await d.wait(500); }
          }
        }
        await d.frame();
      }
      d.note = d.find('.arrest-screen') ? 'arrested' : d.find('.region-card.fail') ? `dawn broke (${last})` : 'finished';
    } finally {
      for (const o of offs) o();
    }
    const done = state.delivered;
    d.note += `: ${done}/${state.targets.length} delivered in ${Math.round(start - (d.dawn() ?? left))} s (${Math.round(d.dawn() ?? left)} s to dawn) · spotted ${spotted} · duels ${duels} · ${story.join('; ')}`;
    d.g.bus.emit('settings:changed', { difficulty: 'normal' });
    d.expect(d.failures().length === 0 && d.errors.length === 0, 'no recorded failures');
  },
});

export const HONEST: Scenario[] = [night('easy'), night('normal'), night('hard')];
