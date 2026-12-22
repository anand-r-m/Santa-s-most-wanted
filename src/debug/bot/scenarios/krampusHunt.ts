/** Region 4: the camera visits Krampus, he taunts, then hunts Santa down after the last elf: the boss fight can't be avoided. */
import type { Scenario } from '../types';
import { playFromHome } from '../flows';

export const krampusHunt: Scenario = {
  id: 'krampus-hunt',
  name: 'Krampus: intro, taunts, the hunt ends in the boss fight, lose, rematch',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.step('the camera visit');
    d.g.bus.emit('scene:change', { to: 'exterior', params: { level: 'r4_pole' } });
    await d.until(() => d.exterior?.level.id === 'r4_pole' && d.on('exterior'), 25000, 'region 4');
    const ext = d.exterior!, pole = ext.northPole;
    await d.until(() => pole.peeking, 15000, 'the camera to visit Krampus');
    await d.until(() => !pole.peeking, 15000, 'the camera to come back');
    d.setup.calm(true);
    d.setup.freezeEnemies();
    d.step('elves');
    let arrests = 0;
    const off = d.g.bus.on('player:arrested', () => arrests++);
    for (const e of ext.level.elves) {
      d.setup.placeSanta(e.tile[0] + 0.5, e.tile[1] + 0.5);
      await d.wait(200);
      const before = pole.rescue.count;
      await d.tap('interact');
      if (e.lock === 'riddle') await d.click('.rid-answer[data-correct="1"]');
      await d.until(() => pole.rescue.count === before + 1, 15000, `elf ${e.id} freed`);
    }
    d.step('the hunt');
    d.setup.calm(false); // the agents have really been called off
    d.setup.placeSanta(20.5, 26.5);
    const t = d.stopwatch();
    while (!d.on('duel') && t() < 60000) {
      d.move(Math.floor(t() / 1500) % 2 ? 1 : -1, 0); // Santa keeps running about
      await d.frame();
    }
    d.stop();
    await d.until(() => d.on('duel') && d.duel!.phase === 'fight', 15000, 'the Krampus fight');
    off();
    d.note = `caught after ${(t() / 1000).toFixed(0)} s`;
    d.expect(d.duel!.state.o.def.name === 'KRAMPUS' && arrests === 0, 'the boss, and no arrest on the way');
    for (const round of [1, 2]) {
      d.step(`lose to the boss (${round})`);
      ext.duels.health.hp = 1;
      await d.until(() => d.find('.arrest-screen'), 60000, 'the arrest screen after losing');
      d.step(`boss rematch (${round})`);
      await d.click('.arrest-retry');
      await d.until(() => d.on('duel') && d.duel!.phase === 'fight', 15000, 'the rematch');
      d.expect(ext.duels.health.hp === ext.duels.health.max, 'full cookies in the rematch');
      d.expect(document.querySelectorAll('.hud-cookies .cookie:not(.lost)').length === ext.duels.health.max, 'the HUD to show full cookies');
    }
    // Longer than the "0 cookies but still fighting" watchdog waits.
    d.setup.god(true);
    await d.wait(13000);
    d.expect(d.on('duel') && d.failures().length === 0, 'the rematch to go on undisturbed');
  },
};
