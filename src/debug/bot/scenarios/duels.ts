/** Scenarios 1–3: the three ways a duel ends. */
import type { Scenario } from '../types';
import { expectControl, fightUntilOver, inExterior, playFromHome, startDuel } from '../flows';

export const duelLoss: Scenario = {
  id: 'duel-loss',
  name: 'duel loss → arrest → Retry → play again',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.step('start duel on the last cookie');
    d.setup.setCookies(1);
    await startDuel(d);
    d.step('lose');
    await d.until(() => d.cookies() === 0, 45000, 'the enemy to take the last cookie');
    d.step('arrest screen');
    await d.until(() => d.find('.arrest-screen'), 10000, 'the arrest screen');
    d.expect(d.scenes().join() === 'exterior', 'the duel to be closed under the arrest screen');
    await d.expectArrestVisible();
    const attempt = (d.state().attempt as number) ?? 0;
    d.step('retry');
    await d.click('.arrest-retry');
    await d.until(() => d.state().attempt === attempt + 1, 8000, 'attempt + 1');
    await inExterior(d);
    d.step('play again');
    d.expect(d.cookies() === d.exterior!.duels.health.max, 'full cookies after Retry');
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const duelWin: Scenario = {
  id: 'duel-win',
  name: 'duel win → gift-wrap → grace period → continue',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    let wanted = 0;
    const off = d.g.bus.on('wanted:add', ({ source }) => source === 'duel' && wanted++);
    try {
      d.step('start duel');
      const enemy = await startDuel(d);
      d.setup.god(true);
      d.setup.weakenDuelEnemy(1);
      d.step('win');
      await fightUntilOver(d);
      await d.until(() => d.on('exterior'), 10000, 'the exterior after winning');
      d.step('gift-wrap and grace');
      d.setup.god(false);
      await d.until(() => enemy.wrapped, 2000, 'the enemy to be gift-wrapped');
      d.expect(d.exterior!.stealth.graceLeft > 0, 'a grace period');
      d.expect(wanted === 1, 'Wanted +1 from the duel');
      d.step('continue');
      await d.until(() => d.exterior!.stealth.graceLeft === 0, 15000, 'the grace period to end');
      d.expect(d.on('exterior'), 'no new duel with the wrapped enemy');
      d.setup.calm(true);
      await expectControl(d);
    } finally {
      off();
    }
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const duelEscape: Scenario = {
  id: 'duel-escape',
  name: 'duel escape → continue',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.step('start duel');
    const enemy = await startDuel(d);
    d.setup.god(true); // so the wait for the escape window can't turn into a loss
    const cookies = d.cookies()!;
    d.step('escape');
    await d.until(() => d.duel?.state.escapeReady, 20000, 'the escape window');
    if (d.touch) await d.click('.duel-escape');
    else await d.tap('interact');
    await d.until(() => d.on('exterior'), 10000, 'the exterior after escaping');
    d.setup.god(false);
    d.step('grace and stun');
    d.expect(d.cookies() === cookies - 1, 'escape to cost one cookie');
    d.expect(d.exterior!.stealth.graceLeft > 0 && enemy.stunLeft > 0, 'a grace period and a stunned enemy');
    d.step('continue');
    d.setup.freezeEnemies();
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};
