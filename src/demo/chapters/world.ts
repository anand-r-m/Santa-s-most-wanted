/** Between nights (summary, draft, loadout, difficulty) and the other three regions. */
import { dialogueById } from '../../systems/dialogue';
import { PROGRESSION } from '../../systems/progressionConfig';
import * as J from '../jumps';
import type { Stage } from '../stage';
import { park, place } from './kit';

export async function levelUp(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(() => J.summary(d));
  await s.shot('summary', async () => {
    await d.until(() => d.find('.rating-stamp'), 6000, 'the stamp');
    await s.say('rating');
  });
  await s.shot('draft', async () => {
    await s.load(() => J.goto(d, 'draft'));
    await s.say('pick');
    await d.press('Digit2');
    await d.wait(500);
    await d.press('Digit2');
    await d.wait(700);
  });
  await s.shot('loadout', async () => {
    await s.load(async () => {
      d.setup.freshHome(true);
      d.g.progress.unlockAllAbilities();
      await d.until(() => d.on('home') && d.find('.home-play'), 20000, 'home');
      await d.wait(900);
      await d.clickText('.home-btn', PROGRESSION.text.home.loadout);
      await d.wait(500);
    });
    await s.say('equip');
  });
  await s.shot('difficulty', async () => {
    await d.click('.lo-close');
    await d.wait(400);
    await d.click('.home-play');
    await d.until(() => d.find('.diff-card'), 4000, 'the difficulty cards');
    s.show('levels');
    for (const id of ['easy', 'hard', 'normal']) {
      await d.wait(s.holdMs('levels') / 3);
      d.find(`.diff-card[data-difficulty="${id}"]`)?.click();
    }
    await d.wait(400);
  });
}

export async function world(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => {
    await J.region(d, 'r2_city');
    const drone = d.exterior!.stealth.enemies.find((e) => e.type.kind === 'drone')!;
    park(s, [drone]);
    d.setup.calm(true);
    drone.mover.x = 6;
    drone.mover.z = 20.5;
    s.anchors.set('drone', () => ({ x: drone.x, y: 1.4, z: drone.z }));
    place(s, 9.5, 26.5);
    await d.wait(500);
  });

  await s.shot('city', async () => {
    void d.go(9.5, 23, { push: 0.7 });
    await s.say('drone');
    const r = d.exterior!.rooftops;
    s.show('jump');
    await d.go(6.5, 18.4, { radius: 0.2, timeoutMs: 4000 });
    await d.wait(150);
    await d.tap('interact');
    await d.until(() => r.busy, 1500, 'the jump').catch(() => undefined);
    await d.until(() => !r.busy, 4000, 'the landing').catch(() => undefined);
    await d.go(6.5, 10.5, { timeoutMs: 900 });
  });

  await s.shot('kerala', async () => {
    await s.load(async () => {
      await J.region(d, 'r3_kerala');
      park(s);
      d.setup.calm(true);
      place(s, 8.5, 11.5);
      await d.wait(500);
    });
    void d.go(12.5, 11.5, { push: 0.6 });
    await s.say('lanterns');
    const team = (d.exterior!.kerala as unknown as { carols: { state: { x: number; z: number } }[] }).carols[0]!.state;
    place(s, team.x + 2.2, team.z);
    d.exterior!.rig.snap(team.x, team.z);
    s.show('carol');
    const t = d.stopwatch(), total = s.holdMs('carol') + 700;
    while (t() < total) {
      const p = d.exterior!.player, gap = Math.hypot(team.x - p.x, team.z - p.z);
      if (gap > 0.35) d.steer(team.x, team.z, Math.min(1, 0.25 + gap * 0.4));
      else d.stop();
      await d.frame();
    }
    d.stop();
  });

  await s.shot('aunty', async () => {
    const e = d.exterior!, k = e.kerala as unknown as { auntyDeck: { next(): unknown } };
    await s.load(async () => {
      place(s, 14.5, 11.5);
      k.auntyDeck.next = () => dialogueById('aunty_salary');
      await d.wait(700);
    });
    d.setup.calm(false);
    const a = e.stealth.spawn('aunty', 11.8, 11.5, 'demo-aunty');
    a.brain.dispatch(14.5, 11.5);
    await d.until(() => d.find('.dialogue-layer.on'), 3500, 'the Aunty').catch(() => (e.kerala as unknown as { openAuntyDialogue(): void }).openAuntyDialogue());
    s.show('aunty');
    await d.wait(s.holdMs('aunty') * 0.6);
    if (!d.find('.dlg-choice')) await d.press('KeyE');
    await d.click('.dlg-choice[data-outcome="success"]', 3000).catch(() => undefined);
    await d.wait(s.holdMs('aunty') * 0.6);
  });

  await s.shot('pole', async () => {
    await s.load(async () => {
      await J.region(d, 'r4_pole');
      park(s);
      d.setup.calm(true);
      place(s, 20.5, 20.5);
      await d.wait(500);
    });
    s.show('elf');
    await d.go(20.5, 17.6, { timeoutMs: 2500 });
    await d.wait(250);
    await d.tap('interact');
    await d.until(() => d.exterior!.northPole.rescue.count > 0, 4000, 'the elf').catch(() => undefined);
    await d.wait(s.holdMs('elf'));
  });
}
