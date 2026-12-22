/** Scenarios 11–13: the whole game, rapid taps, an old save. */
import type { Scenario } from '../types';
import { expectControl, fightUntilOver, inExterior, playFromHome, startDuel } from '../flows';
import { completeRegion, enterHouse, toKrampus, tryPause } from '../world';
import { MENUS } from '../../../systems/menusConfig';
import type { Driver } from '../driver';

/** Summary → Continue → draft → (pick a card) → home. */
async function summaryAndDraft(d: Driver, times = 1): Promise<void> {
  await d.click('.sum-next', 8000, times);
  await d.until(() => d.flowName === 'draft' && d.on('draft'), 8000, 'the draft');
  await d.click('.up-card');
  await d.click('.up-card.sel', 8000, times);
}

export const fullRun: Scenario = {
  id: 'full-run',
  name: 'R1 → R4 → Krampus (lose, win) → ending → credits → home → replay R1',
  async run(d) {
    d.g.progress.data.introSeen = false;
    for (const [n, region] of ['r1_village', 'r2_city', 'r3_kerala'].entries()) {
      d.step(`${region}: play`);
      await playFromHome(d);
      d.expect(d.exterior!.level.id === region, `PLAY to lead to ${region}`);
      d.step(`${region}: deliver`);
      await completeRegion(d);
      d.step(`${region}: summary + draft`);
      await summaryAndDraft(d);
      await d.until(() => d.flowName === 'home' && d.on('home'), 10000, `home after night ${n + 1}`);
    }
    d.step('r4: play');
    await playFromHome(d);
    d.expect(d.exterior!.level.id === 'r4_pole', 'PLAY to lead to r4_pole');
    d.step('r4: rescue the elves');
    await toKrampus(d);
    d.step('krampus: lose');
    d.setup.setCookies(1);
    await d.until(() => d.find('.arrest-screen'), 60000, 'the boss arrest screen');
    await d.expectArrestVisible();
    d.step('krampus: retry and win');
    await d.click('.arrest-retry');
    await d.until(() => d.on('duel') && d.duel!.phase === 'fight', 15000, 'the rematch');
    d.setup.god(true);
    await d.wait(13000); // longer than the "0 cookies but still fighting" watchdog waits
    d.expect(d.on('duel') && d.failures().length === 0, 'the rematch to go on undisturbed');
    d.setup.weakenDuelEnemy(1);
    await fightUntilOver(d);
    await d.until(() => d.flowName === 'summary' && d.on('summary'), 15000, 'the final summary');
    d.step('final summary + draft');
    await summaryAndDraft(d);
    d.step('ending');
    await d.until(() => d.flowName === 'ending' && d.on('ending'), 15000, 'the ending');
    await d.click('.cine-skip', 15000);
    await d.click('.er-go', 10000);
    d.step('credits');
    await d.until(() => d.flowName === 'credits' && d.on('credits'), 10000, 'the credits');
    await d.click('.credits-ui .cine-skip', 10000);
    await d.until(() => d.flowName === 'home' && d.on('home'), 10000, 'home');
    d.step('replay r1');
    await d.wait(1000);
    await d.click('.home-btn');
    await d.click('.level-card');
    await inExterior(d);
    d.expect(d.exterior!.level.id === 'r1_village', 'the replay of region 1');
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const rapidTaps: Scenario = {
  id: 'rapid-taps',
  name: 'rapid repeated taps on every transition button',
  async run(d) {
    d.g.progress.data.introSeen = false;
    const changes: string[] = [];
    const off = d.g.bus.on('flow:state', (s) => changes.push(s.name));
    const once = (what: string, expected: string[]) => {
      d.expect(changes.join() === expected.join(), `${what}: flow changes [${expected.join()}], got [${changes.join()}]`);
      changes.length = 0;
    };
    try {
      d.step('PLAY');
      await d.until(() => d.on('home'), 10000, 'home');
      changes.length = 0;
      await d.click('.home-play', 8000, 4);
      await d.click('.diff-start', 8000, 4);
      await d.until(() => d.on('intro'), 15000, 'the intro');
      once('PLAY', ['intro']);
      d.step('Skip intro');
      await d.click('.cine-skip', 8000, 4);
      await inExterior(d);
      once('Skip', ['region']);

      d.step('pause + Resume');
      for (let i = 0; i < 5; i++) await d.tap('pause').catch(() => undefined);
      if (!d.pauses().includes('menu')) await tryPause(d);
      await d.click('.pause-ui .btn-primary', 5000, 4);
      await d.until(() => !d.pauses().includes('menu'), 3000, 'resumed');

      d.step('arrest Retry');
      d.setup.setCookies(1);
      await startDuel(d);
      await d.until(() => d.find('.arrest-screen'), 45000, 'the arrest screen');
      await d.click('.arrest-retry', 10000, 4);
      if (!d.touch) await d.press('Enter');
      await inExterior(d);
      once('Retry', ['region']);

      d.step('dawn Retry');
      d.setup.calm(true);
      d.setup.setDawn(1);
      await d.click('.region-card.fail .btn', 15000, 4);
      await inExterior(d);
      once('dawn Retry', ['region']);

      d.step('Continue + draft');
      await completeRegion(d);
      changes.length = 0;
      await summaryAndDraft(d, 4);
      await d.until(() => d.flowName === 'home' && d.on('home'), 10000, 'home');
      await d.wait(1500);
      once('Continue + draft', ['draft', 'home']);

      d.step('PLAY again');
      await d.click('.home-play', 8000, 4);
      await inExterior(d);
      once('PLAY', ['region']);

      d.step('Quit + confirm');
      d.expect(await tryPause(d), 'the pause menu');
      await d.clickText('.pause-btn', MENUS.pause.quit, 8000, 4);
      await d.click('.pause-ui .confirm .btn-primary', 5000, 4);
      await d.until(() => d.flowName === 'home' && d.on('home'), 15000, 'home');
      await d.wait(1500);
      once('Quit', ['home']);
    } finally {
      off();
    }
    await d.assertClean({ flow: 'home', scenes: ['home'] });
  },
};

const M8_SAVE = JSON.stringify({
  version: 2,
  settings: { musicVolume: 0.6, sfxVolume: 0.8, outline: true, reduceShake: false },
  completed: { r1_village: 'nice' },
  upgrades: ['soft_boots', 'extra_cookie'],
  abilities: ['snowball', 'coal_bomb', 'ho_ho_ho', 'reindeer_charge'],
  loadout: ['snowball', 'coal_bomb', 'reindeer_charge'],
});

export const oldSave: Scenario = {
  id: 'old-save',
  name: 'load an M8-era (v2) save and play',
  save: M8_SAVE,
  async run(d) {
    d.step('loaded');
    const p = d.g.progress;
    d.expect(p.completed.has('r1_village') && p.hasUpgrade('extra_cookie') && p.loadout.join() === 'snowball,coal_bomb,reindeer_charge', `the old progress to load (by hand: localStorage['smw.save'] = the v2 save, then reload)`);
    d.expect(d.g.ctx.settings().musicVolume === 0.6, 'the old settings to load');
    d.step('play');
    await playFromHome(d);
    d.expect(d.exterior!.level.id === 'r2_city', 'PLAY to lead to region 2');
    d.expect(d.exterior!.duels.health.max > 5, 'the extra cookie');
    d.step('duel');
    await startDuel(d);
    d.setup.god(true);
    d.setup.weakenDuelEnemy(1);
    await fightUntilOver(d);
    await inExterior(d);
    d.setup.god(false);
    d.step('a house');
    d.setup.freezeEnemies();
    d.setup.calm(true);
    await expectControl(d);
    await enterHouse(d, 'b1');
    d.interior!.stealth.undetectable = true;
    await d.assertClean({ flow: 'region', scenes: ['exterior', 'interior'] });
  },
};
