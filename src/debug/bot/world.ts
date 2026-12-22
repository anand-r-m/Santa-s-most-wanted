/** Flows through the world: houses, chimneys, a whole delivery, pausing, quitting, the Krampus gate. */
import { findPath } from '../../world/pathfinding';
import { MENUS } from '../../systems/menusConfig';
import type { Driver } from './driver';
import { inExterior } from './flows';

/** Jump to a region (set-up) and wait until it is playable. */
export async function enterRegion(d: Driver, regionId: string): Promise<void> {
  d.setup.jumpToRegion(regionId);
  await d.until(() => d.flowName === 'region' && d.exterior?.level.id === regionId && d.on('exterior'), 25000, `region ${regionId}`);
  await d.wait(600);
}

/** Walk (or, across roofs and canals, set-up teleport) to a house until its prompt is up. */
export async function walkToHouse(d: Driver, houseId: string): Promise<void> {
  const ext = d.exterior!;
  const h = ext.level.houses.find((x) => x.id === houseId)!;
  const [hx, hz] = h.tile, [w, ht] = h.size;
  const at: [number, number] = [Math.floor(ext.player.x), Math.floor(ext.player.z)];
  let best: { x: number; z: number; len: number } | null = null;
  let any: [number, number] | null = null;
  for (let z = hz - 1; z <= hz + ht; z++) {
    for (let x = hx - 1; x <= hx + w; x++) {
      if ((x >= hx && x < hx + w && z >= hz && z < hz + ht) || ext.level.grid.isSolid(x, z)) continue;
      any ??= [x, z];
      const len = findPath(ext.level.grid, at, [x, z]).length;
      if (len && (!best || len < best.len)) best = { x: x + 0.5, z: z + 0.5, len };
    }
  }
  const there = () => ext.region.system.target?.id === houseId;
  if (best) await d.walkTo(best.x, best.z, { stopWhen: there, radius: 0.2 });
  if (!there()) {
    d.expect(any, `a free tile next to ${houseId}`);
    d.setup.placeSanta(any![0] + 0.5, any![1] + 0.5);
  }
  await d.until(there, 5000, `the prompt at ${houseId}`);
}

/** Santa down the chimney of a non-riddle house, with control. */
export async function enterHouse(d: Driver, houseId: string): Promise<void> {
  await walkToHouse(d, houseId);
  await d.tap('interact');
  await d.until(() => d.on('interior') && d.interior!.flow.phase === 'sneak', 20000, 'inside the house');
  await closeHouseCard(d);
}

/** The very first house of a save opens with a card. */
export async function closeHouseCard(d: Driver): Promise<void> {
  await d.wait(400);
  if (d.find('.house-card-ok')) await d.click('.house-card-ok');
  await d.until(() => !d.pauses().includes('house-card'), 3000, 'the first-house card to close');
}

export async function walkToSpot(d: Driver, spot: 'letter' | 'gift' | 'exit', p: { x: number; z: number }): Promise<void> {
  await d.walkTo(p.x, p.z, { radius: 0.15, stopWhen: () => d.interior?.spots.spot === spot });
  await d.until(() => d.interior?.spots.spot === spot, 4000, `the ${spot} prompt`);
}

/** Letter → gift → fireplace → back on the roof, all through real input. The parent is blinded (set-up). */
export async function deliverInside(d: Driver): Promise<void> {
  const i = d.interior!;
  i.stealth.undetectable = true;
  await walkToSpot(d, 'letter', i.plan.letter);
  await d.tap('interact');
  await d.until(() => d.find('.letter-layer.on'), 4000, 'the letter');
  await d.wait(300);
  if (d.touch) await d.click('.letter-card');
  else await d.press('KeyE');
  await d.until(() => !d.find('.letter-layer.on'), 4000, 'the letter to close');
  await walkToSpot(d, 'gift', i.built.drop);
  await d.tap('interact');
  await d.click(d.find('.gp-gift[data-wanted="1"]') ? '.gp-gift[data-wanted="1"]' : '.gp-gift');
  await d.click('.gp-place');
  await d.until(() => i.flow.phase === 'ready', 8000, 'the gift under the tree');
  await walkToSpot(d, 'exit', i.spawn);
  await d.tap('interact');
  await inExterior(d);
}

/** Set-up: mark every gift but `keep` delivered, then deliver that one for real → the dawn summary. */
export async function completeRegion(d: Driver): Promise<void> {
  const ext = d.exterior!;
  const open = ext.level.houses.filter((h) => h.target && h.lock !== 'riddle');
  const keep = open[0]!;
  const state = ext.region.system.state;
  for (const t of state.targets) {
    if (t.id === keep.id) continue;
    state.start(t.id);
    state.complete(t.id);
  }
  d.setup.freezeEnemies();
  d.setup.calm(true);
  await enterHouse(d, keep.id);
  await deliverInside(d);
  await d.until(() => d.flowName === 'summary' && d.on('summary'), 15000, 'the dawn summary');
}

/** Esc / the pause button, if the game can be paused right now and the button can be reached. */
export async function tryPause(d: Driver): Promise<boolean> {
  if (!d.pauses().includes('menu')) {
    if (d.touch) {
      try {
        await d.tap('pause');
      } catch {
        return false; // covered by a wipe or a card: a thumb couldn't either
      }
    } else await d.press('Escape');
  }
  for (let i = 0; i < 6 && !d.pauses().includes('menu'); i++) await d.frame();
  return d.pauses().includes('menu');
}

/** Pause, check the night stands still, resume with the real button. Returns false where pausing is not possible. */
export async function pauseResume(d: Driver, label: string): Promise<boolean> {
  if (!(await tryPause(d))) {
    console.info(`[bot] ${label}: could not pause`);
    return false;
  }
  const dawn = d.dawn(), stack = d.scenes().join();
  await d.wait(700);
  d.expect(d.dawn() === dawn, `the dawn clock frozen while paused (${label})`);
  if (d.scenes().join() !== stack) console.info(`[bot] ${label}: a scene load finished while paused`);
  await d.click('.pause-ui .btn-primary');
  await d.until(() => !d.pauses().includes('menu'), 3000, `resume (${label})`);
  return true;
}

/** Pause → Quit → confirm, then the home screen must be clean. */
export async function quitFromPause(d: Driver, times = 1): Promise<void> {
  d.expect(await tryPause(d), 'the pause menu');
  await d.clickText('.pause-btn', MENUS.pause.quit);
  await d.click('.pause-ui .confirm .btn-primary', 5000, times);
  await d.until(() => d.flowName === 'home' && d.on('home'), 20000, 'home after quitting');
  await d.wait(1500);
  await d.assertClean({ flow: 'home', scenes: ['home'] });
}

/** Region 4: free every elf (teleport next to each, E, riddle if locked), then walk into the yard → the boss duel. */
export async function toKrampus(d: Driver): Promise<void> {
  const ext = d.exterior!;
  d.setup.calm(true);
  d.setup.freezeEnemies();
  await d.until(() => ext.northPole.introOver, 20000, 'the camera visit to Krampus to end');
  const rescue = ext.northPole.rescue;
  for (const e of ext.level.elves) {
    d.setup.placeSanta(e.tile[0] + 0.5, e.tile[1] + 0.5);
    await d.wait(200);
    const before = rescue.count;
    await d.tap('interact');
    if (e.lock === 'riddle') await d.click('.rid-answer[data-correct="1"]');
    await d.until(() => rescue.count === before + 1, 15000, `elf ${e.id} freed`);
  }
  const [yx, yz] = ext.level.bossGate!.yardTile;
  const [gx, gz] = ext.level.bossGate!.tile;
  d.setup.placeSanta(gx, gz + 3);
  await d.wait(1500); // the gate slides open
  await d.walkTo(yx + 0.5, yz + 0.5, { stopWhen: () => !d.on('exterior') || ext.stealth.locked, timeoutMs: 20000 }).catch(() => undefined);
  await d.until(() => d.on('duel') && d.duel!.phase === 'fight', 15000, 'the Krampus fight');
}
