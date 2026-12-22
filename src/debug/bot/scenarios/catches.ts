/** Scenarios 4–6: two catches at once, the parent indoors, the kid waking. */
import type { Scenario } from '../types';
import { expectControl, fightUntilOver, inExterior, playFromHome, startDuel } from '../flows';
import { deliverInside, enterHouse } from '../world';
import type { Driver } from '../driver';

export const twoCatch: Scenario = {
  id: 'two-catch',
  name: 'two enemies catch Santa on the same frame',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    let duels = 0, arrests = 0;
    const offs = [d.g.bus.on('duel:start', () => duels++), d.g.bus.on('player:arrested', () => arrests++)];
    try {
      d.step('two agents on Santa at once');
      d.setup.freezeEnemies();
      d.setup.calm(true);
      const a = d.setup.spawnNearSanta('tax_agent');
      const b = d.setup.spawnNearSanta('security_guard', 1.3, a);
      const p = d.exterior!.player;
      for (const e of [a, b]) {
        e.mover.x = p.x + 0.2;
        e.mover.z = p.z;
        (e.brain as unknown as { enter(s: string): void }).enter('chase');
      }
      d.setup.calm(false);
      await d.until(() => d.on('duel'), 10000, 'a duel');
      await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight');
      d.expect(duels === 1 && d.scenes().join() === 'exterior,duel' && arrests === 0, `exactly one duel (${duels}) and no arrest`);
      d.step('win');
      d.setup.god(true);
      d.setup.weakenDuelEnemy(1);
      await fightUntilOver(d);
      await inExterior(d);
      d.setup.god(false);
      d.expect([a, b].filter((e) => e.wrapped).length === 1, 'exactly one agent wrapped');
      d.expect(d.exterior!.stealth.graceLeft > 0 && duels === 1, 'grace, no second duel straight away');
    } finally {
      for (const off of offs) off();
    }
    d.setup.freezeEnemies();
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

/** Walk at the parent until he has Santa. */
async function getCaught(d: Driver): Promise<void> {
  const i = d.interior!;
  const t = d.stopwatch();
  while (!i.stealth.locked) {
    d.expect(t() < 45000, 'the parent to catch Santa');
    const par = i.stealth.parent;
    await d.walkTo(par.x, par.z, { radius: 0.3, timeoutMs: 20000, stopWhen: () => i.stealth.locked || Math.hypot(par.x - i.player.x, par.z - i.player.z) < 0.4 }).catch(() => undefined);
    await d.frame();
  }
}

export const parentCatch: Scenario = {
  id: 'parent-catch',
  name: 'caught by the parent inside → arrest → Retry',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    d.step('down the chimney');
    await enterHouse(d, 'h1');
    d.step('walk into the parent');
    await getCaught(d);
    d.step('arrest screen');
    await d.until(() => d.find('.arrest-screen'), 10000, 'the arrest screen');
    await d.expectArrestVisible();
    d.step('retry');
    const attempt = d.state().attempt as number;
    await d.click('.arrest-retry');
    await d.until(() => d.state().attempt === attempt + 1, 8000, 'attempt + 1');
    await inExterior(d);
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const kidWakes: Scenario = {
  id: 'kid-wakes',
  name: 'the kid wakes → success, okay, fail',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    d.step('down the chimney');
    await enterHouse(d, 'h1');
    const i = d.interior!;
    i.stealth.undetectable = false;
    let wanted = 0;
    const off = d.g.bus.on('wanted:add', ({ source }) => source === 'kid_woke' && wanted++);
    try {
      for (const outcome of ['success', 'okay', 'fail']) {
        d.step(`wake → ${outcome}`);
        await d.wait(400);
        // Set-up: a nearly full wake meter and one noise by the bed.
        i.stealth.wake.value = 0.99;
        d.g.bus.emit('noise:emitted', { x: i.built.bed.x, z: i.built.bed.z, radius: 0.5, source: 'dash' });
        await d.until(() => d.find('.dialogue-layer.on'), 8000, 'the dialogue');
        const choice = `.dlg-choice[data-outcome="${outcome}"]`;
        await d.until(() => {
          if (d.find(choice)) return true;
          if (d.touch) void d.click('.dlg-line', 500).catch(() => undefined);
          else {
            d.keyDown('KeyE');
            d.keyUp('KeyE');
          }
          return false;
        }, 10000, 'the choices');
        await d.click(choice);
        const t = d.stopwatch();
        while (d.find('.dialogue-layer.on')) {
          d.expect(t() < 10000, 'the dialogue to close');
          if (d.touch) await d.click('.dlg-line', 3000).catch(() => undefined);
          else await d.press('KeyE');
          await d.wait(150);
        }
        d.expect(outcome === 'fail' ? wanted === 1 : wanted === 0 && !i.stealth.wake.woke, `the ${outcome} effect (wanted ${wanted}, woke ${i.stealth.wake.woke})`);
      }
    } finally {
      off();
    }
    d.step('finish the delivery');
    await deliverInside(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};

export const arrestQuit: Scenario = {
  id: 'arrest-quit',
  name: 'arrest outside and inside → Accept fate → home → PLAY again',
  async run(d) {
    for (const where of ['outside', 'inside'] as const) {
      d.step(`${where}: play`);
      await playFromHome(d);
      if (where === 'outside') {
        d.setup.setCookies(1);
        await startDuel(d);
      } else {
        d.setup.calm(true);
        await enterHouse(d, 'h1');
        await getCaught(d);
      }
      d.step(`${where}: Accept fate`);
      await d.until(() => d.find('.arrest-screen'), 45000, 'the arrest screen');
      await d.expectArrestVisible();
      await d.click('.arrest-quit');
      await d.until(() => d.flowName === 'home' && d.on('home'), 10000, 'the home screen');
      await d.assertClean({ flow: 'home', scenes: ['home'] });
    }
    d.step('play again');
    await playFromHome(d);
    d.setup.calm(true);
    await expectControl(d);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};
