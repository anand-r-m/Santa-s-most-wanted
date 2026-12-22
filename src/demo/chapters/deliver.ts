/** One whole delivery: riddle lock, chimney, parent, toys, letter, the kid wakes, the right gift, out again. */
import { dialogueById } from '../../systems/dialogue';
import type { InteriorModals } from '../../scenes/interior/interiorModals';
import type { RoomPlan } from '../../world/roomPlan';
import * as J from '../jumps';
import type { Stage } from '../stage';
import { park, place } from './kit';

export async function deliver(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => {
    await J.region(d, 'r1_village');
    park(s);
    d.setup.calm(true);
    place(s, 10.5, 9.5);
    await d.wait(500);
    if (s.skips('riddle')) await J.house(d, 'h3'); // that shot is the way in
  });

  const ext = d.exterior!;
  await s.shot('riddle', async () => {
    await d.go(7.4, 7.6, { stopWhen: () => ext.region.system.target?.id === 'h3' });
    await d.wait(350);
    await d.tap('interact');
    await d.until(() => d.find('.riddle-layer.on'), 4000, 'the riddle');
    await d.wait(500);
    await s.say('timer');
    await d.click('.rid-answer[data-correct="1"]');
  });
  await d.until(() => d.on('interior') && d.interior!.flow.phase === 'sneak', 20000, 'inside');

  const i = d.interior!, plan = i.plan as unknown as RoomPlan, st = i.stealth;
  const modals = (i as unknown as { modals: InteriorModals }).modals;
  const spot = (name: string) => () => i.spots.spot === name;
  const parent = st.parent;
  st.undetectable = true;
  parent.stunLeft = 1e6;
  parent.mover.x = 11.5;
  parent.mover.z = 8.5;

  await s.shot('inside', async () => {
    await s.say('chain');
    s.show('tiptoe');
    const walk = d.go(5.4, 4.6, { push: 0.6 });
    await d.wait(s.holdMs('tiptoe'));
    await walk;
  });

  await s.shot('parent', async () => {
    const sofa = plan.hides.find((h) => h.id === 'sofa') ?? plan.hides[0]!;
    s.anchors.set('hide', () => ({ x: (sofa.x0 + sofa.x1) / 2, y: 0.4, z: (sofa.z0 + sofa.z1) / 2 }));
    parent.stunLeft = 0;
    parent.brain.dispatch(7.5, 5.5);
    s.show('hide');
    await d.go(sofa.x1 + 0.4, sofa.z0 - 0.4, { push: 0.6, timeoutMs: 3500, stopWhen: () => st.hiddenIn !== null });
    await d.wait(s.holdMs('hide'));
    parent.brain.standDown();
  });
  parent.watcher.awareness.reset();

  const door = plan.toys.find((t) => Math.floor(t.x) === 10 && Math.floor(t.z) === 4) ?? plan.toys[0]!;
  await s.shot('toys', async () => {
    s.anchors.set('toy', () => ({ x: door.x, y: 0.2, z: door.z }));
    s.show('toy');
    const walk = d.go(9.2, 5.4, { push: 0.65, timeoutMs: 5000 });
    await d.wait(s.holdMs('toy'));
    await walk;
    await d.go(door.x, door.z, { radius: 0.2, push: 0.65, timeoutMs: 2500 });
    st.wake.value = Math.max(st.wake.value, 0.55);
    s.show('wake');
    const on = d.go(11, 2.9, { push: 0.65, timeoutMs: 3000 });
    await d.wait(s.holdMs('wake'));
    await on;
  });

  await s.shot('letter', async () => {
    await d.go(plan.letter.x, plan.letter.z, { radius: 0.15, push: 0.65, timeoutMs: 6000, stopWhen: spot('letter') });
    await d.tap('interact');
    await d.until(() => d.find('.letter-layer.on'), 4000, 'the letter');
    await s.say('read');
    await d.press('KeyE');
    await d.wait(250);
  });

  await s.shot('awake', async () => {
    void d.go(11, 3.2, { push: 0.65, timeoutMs: 1200 });
    d.g.bus.emit('interior:kidWoke', { houseId: 'h3' });
    (modals as unknown as { pendingDef: unknown }).pendingDef = dialogueById('kid_reindeer');
    await d.until(() => d.find('.dialogue-layer.on'), 5000, 'the dialogue');
    await s.say('talk');
    if (!d.find('.dlg-choice')) await d.press('KeyE');
    await d.click('.dlg-choice[data-outcome="okay"]');
    await s.say('answer');
    for (let k = 0; k < 6 && modals.active; k++) {
      await d.press('KeyE');
      await d.wait(300);
    }
  });

  await s.shot('gift', async () => {
    await d.go(i.built.drop.x, i.built.drop.z, { radius: 0.15, push: 1, timeoutMs: 7000, stopWhen: spot('gift') });
    await d.tap('interact');
    await d.until(() => d.find('.gift-layer.on'), 4000, 'the gift picker');
    await s.say('pick');
    await d.click('.gp-gift[data-wanted="1"]');
    await d.wait(450);
    await d.click('.gp-place');
    await d.until(() => i.flow.phase === 'ready', 8000, 'the gift under the tree');
  });

  await s.shot('out', async () => {
    s.show('up');
    await d.go(i.spawn.x, i.spawn.z, { radius: 0.15, timeoutMs: 5000, stopWhen: spot('exit') });
    await d.tap('interact');
    await d.until(() => d.on('exterior') && !d.exterior!.region.locked, 20000, 'the roof');
    await s.say('done');
  });
}
