/** Scenarios 7–8: riddle failures and the dawn running out everywhere. */
import type { Scenario } from '../types';
import { expectControl, inExterior, playFromHome, startDuel } from '../flows';
import { enterHouse, walkToHouse } from '../world';
import type { Driver } from '../driver';

export const riddleFail: Scenario = {
  id: 'riddle-fail',
  name: 'riddle wrong answer and timeout → noise + Wanted',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    let noise = 0, wanted = 0;
    const offs = [
      d.g.bus.on('noise:emitted', (n) => n.source === 'clang' && noise++),
      d.g.bus.on('wanted:add', (w) => w.source === 'riddle' && wanted++),
    ];
    try {
      d.step('open the lock');
      await walkToHouse(d, 'h3');
      await d.tap('interact');
      await d.until(() => d.find('.riddle-layer.on'), 5000, 'the riddle');
      d.step('wrong answer');
      await d.click('.rid-answer[data-correct="0"]');
      await d.until(() => noise === 1 && wanted === 1, 3000, 'noise + Wanted');
      await d.wait(900);
      d.step('timeout');
      d.exterior!.riddle.lock.timeLeft = 0.3; // set-up: don't sit out the 20 s
      await d.until(() => noise === 2 && wanted === 2, 5000, 'noise + Wanted on timeout');
      await d.wait(900);
      d.expect(d.exterior!.stealth.wanted.level >= 1, 'a Wanted level');
      d.step('back off');
      await d.click('.rid-back');
      await d.until(() => !d.find('.riddle-layer.on'), 3000, 'the riddle to close');
      d.setup.freezeEnemies();
      await expectControl(d);
    } finally {
      for (const off of offs) off();
    }
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const riddleWipe: Scenario = {
  id: 'riddle-wipe-e',
  name: 'E while the duel wipe closes next to a riddle chimney does not open the riddle',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    await walkToHouse(d, 'h3');
    d.step('caught next to the chimney, press E');
    d.setup.freezeEnemies();
    d.setup.spawnNearSanta('tax_agent');
    d.setup.god(true);
    d.setup.calm(false);
    await d.until(() => d.find('.duel-wipe.closed'), 15000, 'the wipe');
    if (d.touch) {
      const use = d.find('.tc-btn[data-action="interact"]');
      if (use) await d.tap('interact').catch(() => undefined);
    } else await d.press('KeyE');
    await d.wait(300);
    d.expect(!d.find('.riddle-layer.on') && !d.exterior!.riddle.active, 'no riddle behind the wipe');
    await d.until(() => d.duel?.phase === 'fight', 10000, 'the fight');
    d.expect(!d.find('.riddle-layer.on'), 'no riddle over the duel');
    d.step('escape');
    await d.until(() => d.duel?.state.escapeReady, 20000, 'the escape window');
    if (d.touch) await d.click('.duel-escape');
    else await d.tap('interact');
    await inExterior(d);
    d.setup.god(false);
    d.setup.freezeEnemies();
    d.setup.calm(true);
    d.expect(!d.exterior!.riddle.active, 'no riddle after the duel');
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

/** Run the clock out, expect the dawn card on a clean stack, Retry, play. */
async function dawnOut(d: Driver): Promise<void> {
  const attempt = d.state().attempt as number;
  d.step('dawn runs out');
  d.setup.setDawn(1.2);
  await d.until(() => d.find('.region-card.fail'), 15000, 'the dawn card');
  await d.clickable('.region-card.fail .btn');
  d.step('retry');
  await d.click('.region-card.fail .btn');
  await d.until(() => d.state().attempt === attempt + 1, 8000, 'attempt + 1');
  await inExterior(d);
  d.setup.calm(true);
  await expectControl(d);
  await d.assertClean({ flow: 'region', scenes: ['exterior'] });
}

export const dawnExterior: Scenario = {
  id: 'dawn-exterior',
  name: 'dawn in the exterior',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    await dawnOut(d);
  },
};

export const dawnHouse: Scenario = {
  id: 'dawn-house',
  name: 'dawn inside a house',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    await enterHouse(d, 'h1');
    d.interior!.stealth.undetectable = true;
    await dawnOut(d);
  },
};

export const dawnDuel: Scenario = {
  id: 'dawn-duel',
  name: 'dawn in a duel',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.step('start duel');
    await startDuel(d);
    d.setup.god(true);
    await dawnOut(d);
  },
};

export const dawnDialogue: Scenario = {
  id: 'dawn-dialogue',
  name: 'dawn in a dialogue',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    await enterHouse(d, 'h1');
    d.step('wake the kid');
    const i = d.interior!;
    i.stealth.wake.value = 0.99;
    d.g.bus.emit('noise:emitted', { x: i.built.bed.x, z: i.built.bed.z, radius: 0.5, source: 'dash' });
    await d.until(() => d.find('.dialogue-layer.on'), 8000, 'the dialogue');
    await dawnOut(d);
  },
};
