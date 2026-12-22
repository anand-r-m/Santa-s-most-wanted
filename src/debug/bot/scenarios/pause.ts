/** Scenarios 9–10: pause / resume inside every transition, and quit-to-home from every scene type. */
import type { Scenario } from '../types';
import { expectControl, fightUntilOver, inExterior, playFromHome, startDuel } from '../flows';
import { closeHouseCard, enterRegion, pauseResume, quitFromPause, toKrampus, tryPause, walkToHouse, walkToSpot } from '../world';
import { MENUS } from '../../../systems/menusConfig';
import type { Driver } from '../driver';

export const pauseTransitions: Scenario = {
  id: 'pause-transitions',
  name: 'pause/resume during chimney, interior, duel wipe + VS, summary, jump, ferry',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    d.setup.freezeEnemies();

    d.step('chimney hop');
    await walkToHouse(d, 'h1');
    await d.tap('interact');
    await d.wait(100);
    d.expect(await pauseResume(d, 'chimney hop'), 'pause during the hop');
    d.step('chimney sink');
    await d.until(() => d.exterior!.region.trip.phase === 'sink', 8000, 'the sink');
    await pauseResume(d, 'sink');
    d.step('interior drop');
    await d.until(() => d.on('interior'), 15000, 'the interior');
    await pauseResume(d, 'drop');
    await d.until(() => d.interior!.flow.phase === 'sneak', 10000, 'control inside');
    await closeHouseCard(d);
    d.step('climb');
    const i = d.interior!;
    i.stealth.undetectable = true;
    i.flow.letterRead = true; // set-up: the gift already under the tree
    i.flow.phase = 'ready';
    i.flow.giftPlaced = true;
    await walkToSpot(d, 'exit', i.spawn);
    await d.tap('interact');
    await d.until(() => i.flow.phase === 'climb', 1000, 'the climb to start (E at the fireplace)');
    d.expect(await pauseResume(d, 'climb'), 'pause during the climb');
    d.step('rise');
    await d.until(() => d.scenes().join() === 'exterior', 10000, 'out of the chimney');
    await pauseResume(d, 'rise');
    await d.until(() => !d.exterior!.region.trip.busy, 8000, 'back on the ground');

    d.step('duel wipe');
    d.setup.calm(false);
    d.setup.spawnNearSanta('tax_agent');
    await d.until(() => d.find('.duel-wipe.closed'), 15000, 'the wipe');
    await pauseResume(d, 'wipe');
    d.step('VS card');
    await d.until(() => d.find('.vs-card') || d.duel?.phase === 'fight', 8000, 'the VS card');
    if (d.find('.vs-card')) await pauseResume(d, 'VS card');
    await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight');
    d.setup.god(true);
    d.setup.weakenDuelEnemy(1);
    await fightUntilOver(d);
    d.step('duel end wipe');
    await pauseResume(d, 'duel end');
    await inExterior(d);
    d.setup.god(false);

    d.step('rooftop jump');
    await enterRegion(d, 'r2_city');
    d.setup.calm(true);
    const j = d.exterior!.level.jumps[0]!;
    d.setup.placeSanta(j.from[0] + 0.5, j.from[1] + 0.5);
    await d.wait(600);
    await d.tap('interact');
    await d.until(() => d.exterior!.rooftops.busy, 3000, 'mid-jump');
    d.expect(await pauseResume(d, 'jump'), 'pause mid-jump');
    await d.until(() => !d.exterior!.rooftops.busy, 8000, 'landing');

    d.step('ferry');
    await enterRegion(d, 'r3_kerala');
    d.setup.calm(true);
    const f = d.exterior!.level.ferries[0]!;
    d.setup.placeSanta(f.from[0] + 0.5, f.from[1] + 0.5);
    await d.wait(600);
    await d.tap('interact');
    await d.until(() => d.exterior!.kerala.ridingFerry, 3000, 'on the ferry');
    d.expect(await pauseResume(d, 'ferry'), 'pause on the ferry');
    await d.until(() => !d.exterior!.kerala.ridingFerry, 12000, 'the other jetty');

    d.step('summary');
    d.g.bus.emit('flow:event', {
      type: 'forceComplete',
      result: { regionId: 'r3_kerala', delivered: 6, total: 6, right: 6, gifts: [], secondsLeft: 100, dawnSeconds: 420, spotted: 0, woken: 0, duelsWon: 0, elves: 0 },
    });
    await d.until(() => d.on('summary'), 10000, 'the summary');
    d.expect(!(await tryPause(d)), 'no pause menu on the summary');
    await d.click('.sum-next');
    await d.until(() => d.flowName === 'draft' && d.on('draft'), 8000, 'the draft');
    await d.click('.up-card');
    await d.click('.up-card.sel');
    await d.until(() => d.flowName === 'home' && d.on('home'), 10000, 'home');
    await d.assertClean({ flow: 'home', scenes: ['home'] });
  },
};

async function again(d: Driver): Promise<void> {
  d.step(`${d.current} → start again`);
  await playFromHome(d);
  d.setup.calm(true);
  d.setup.freezeEnemies();
  await expectControl(d);
}

export const quitEverywhere: Scenario = {
  id: 'quit-scenes',
  name: 'quit to home from pause in exterior, interior (also loading), duel, boss; start again',
  async run(d) {
    d.step('play');
    await playFromHome(d);

    d.step('quit: exterior');
    await quitFromPause(d);
    await again(d);

    d.step('quit: interior');
    await walkToHouse(d, 'h1');
    await d.tap('interact');
    await d.until(() => d.on('interior'), 20000, 'the interior');
    await quitFromPause(d);
    await again(d);

    d.step('quit: interior still loading');
    await walkToHouse(d, 'h1');
    const assets = d.g.ctx.assets;
    const preload = assets.preload.bind(assets);
    // Set-up: a slow phone. The load takes 3 s, long enough to quit in the middle of it.
    assets.preload = async (ids) => {
      await preload(ids);
      await new Promise((r) => setTimeout(r, 3000));
    };
    try {
      await d.tap('interact');
      await d.until(() => d.g.scenes.busy, 10000, 'the interior to be loading');
      d.expect(await tryPause(d), 'the pause menu while loading');
      await d.clickText('.pause-btn', MENUS.pause.quit);
      await d.click('.pause-ui .confirm .btn-primary');
      await d.wait(4500);
    } finally {
      assets.preload = preload;
    }
    await d.until(() => d.on('home') && !d.g.scenes.busy, 15000, 'home');
    await d.assertClean({ flow: 'home', scenes: ['home'] });
    await again(d);

    d.step('quit: duel');
    d.setup.calm(false);
    await startDuel(d);
    await quitFromPause(d);
    await again(d);

    d.step('quit: boss duel');
    await enterRegion(d, 'r4_pole');
    await toKrampus(d);
    await quitFromPause(d);
    await again(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};
