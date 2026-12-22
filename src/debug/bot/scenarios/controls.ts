/** The indoor gaits, the first-house card, mouse buttons in a duel and the Christmas Spirit super, all through real input. */
import type { Scenario } from '../types';
import { newPointerId, pointer } from '../input';
import { fightUntilOver, playFromHome, startDuel } from '../flows';
import { deliverInside, tryPause, walkToHouse } from '../world';

export const controls: Scenario = {
  id: 'controls',
  name: 'first-house card, tiptoe / walk, mouse, the super',
  async run(d) {
    d.step('play');
    await playFromHome(d);
    d.setup.calm(true);
    d.setup.freezeEnemies();
    d.step('the first-house card');
    await walkToHouse(d, 'h1');
    await d.tap('interact');
    await d.until(() => d.find('.house-card-ok'), 20000, 'the first-house card');
    const dawn = d.dawn();
    await d.wait(600);
    d.expect(d.dawn() === dawn, 'the dawn clock to wait for the card');
    if (!d.touch) {
      d.expect(await tryPause(d), 'the pause menu over the card');
      await d.click('.pause-ui .btn-primary');
      await d.wait(200);
      d.expect(d.find('.house-card-ok'), 'the card still there after a pause');
      await d.press('KeyE');
    } else await d.click('.house-card-ok');
    await d.until(() => !d.find('.house-card-ok') && d.pauses().length === 0, 3000, 'the card to close');
    d.step('tiptoe and walk');
    const i = d.interior!, base = d.g.ctx.config.player.runSpeed;
    i.stealth.undetectable = true;
    /** Top speed over a short push toward the letter and back. */
    const speed = async (push: number, during?: () => void) => {
      let top = 0;
      for (const p of [i.plan.letter, i.spawn]) {
        const t = d.stopwatch();
        let told = false;
        while (t() < 900) {
          d.steer(p.x, p.z, push);
          if (t() > 250 && !told) {
            told = true;
            if (p === i.plan.letter) during?.();
          }
          await d.frame();
          top = Math.max(top, i.player.motion.speed);
        }
      }
      d.stop();
      await d.wait(200);
      return top / base;
    };
    const gait = () => d.find('.gait-badge')?.dataset.gait;
    const tip = await speed(0.6);
    d.expect(tip < 0.46, `tiptoeing by default (${tip.toFixed(2)} of run speed)`);
    // C while the movement keys are held; a full push on touch.
    const walk = await speed(1, d.touch ? undefined : () => { d.keyDown('KeyC'); d.keyUp('KeyC'); });
    d.expect(walk > 0.55 && walk < 0.68, `walking after the switch (${walk.toFixed(2)} of run speed)`);
    if (!d.touch) {
      d.expect(gait() === 'walk', 'the badge to say Walking');
      await d.press('ControlLeft');
      await d.wait(100);
    }
    d.expect(gait() === 'tiptoe', 'the badge to say Tiptoeing');
    d.step('finish the delivery');
    await deliverInside(d);
    d.setup.calm(false);
    d.step('duel');
    await startDuel(d);
    d.setup.god(true);
    const s = d.duel!.state;
    if (!d.touch) {
      const canvas = d.find('#game-canvas')!;
      const click = async (button: number) => {
        const id = newPointerId();
        pointer(canvas, 'pointerdown', false, id, innerWidth / 2, innerHeight / 2, button);
        await d.wait(50);
        pointer(canvas, 'pointerup', false, id, innerWidth / 2, innerHeight / 2, button);
        await d.frame();
      };
      await click(0);
      await d.until(() => s.melee.active, 1000, 'left click to swing');
      await click(2);
      d.expect(!s.stampede, 'no super on an empty meter');
      s.spirit.value = 1;
      await d.wait(200);
      d.expect(d.find('.ab-super.ready'), 'the glowing Q slot');
      const hp = s.enemy.hp;
      await click(2);
      await d.until(() => s.stampede, 1000, 'right click to start the stampede');
      await d.until(() => s.enemy.hp < hp, 3000, 'the stampede to hit');
    } else {
      d.expect(!d.find('.tc-btn[data-action="super"]:not(.tc-hidden)'), 'no super button on an empty meter');
      s.spirit.value = 1;
      const hp = s.enemy.hp;
      await d.tap('super');
      await d.until(() => s.stampede, 1000, 'the button to start the stampede');
      await d.until(() => s.enemy.hp < hp, 3000, 'the stampede to hit');
    }
    d.expect(s.enemy.maxHp === 8, `the tax agent at 8 HP on Normal (${s.enemy.maxHp})`);
    await d.until(() => !s.stampede, 3000, 'the stampede to end');
    d.expect(s.ai.state === 'stunned', 'the agent stunned');
    d.step('win');
    d.setup.weakenDuelEnemy(1);
    await fightUntilOver(d);
    await d.until(() => d.on('exterior'), 10000, 'the exterior after winning');
    d.setup.god(false);
    d.setup.calm(true);
    await d.wait(500);
    await d.assertClean({ flow: 'region', scenes: ['exterior'] });
  },
};
