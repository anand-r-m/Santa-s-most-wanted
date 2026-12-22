/** Krampus, the audit notice, the end card. */
import * as J from '../jumps';
import type { Stage } from '../stage';
import { brawl, dodge } from './duel';
import { park, place } from './kit';

export async function boss(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => {
    await J.region(d, 'r4_pole');
    park(s);
    d.setup.calm(true);
    place(s, 20.5, 12.5);
    await d.wait(600);
  });
  await s.shot('krampus', async () => {
    s.show('vs');
    await J.boss(d);
    await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight');
    s.clear();
    void s.zoom(14, 900);
    const sim = d.duel!.state;
    await brawl(s, 2600);
    s.show('attack');
    s.o.callout(null);
    sim.setBossPhase(3);
    await d.until(() => sim.ai.state === 'windup' && sim.ai.windupProgress > 0.3, 9000, 'a phase-3 attack');
    await s.freeze('attack', 0.06);
    await dodge(s);
    s.show('last');
    sim.enemy.hp = 1;
    await brawl(s, 6000);
    await d.until(() => d.duel?.phase === 'end', 3000, 'the last hit').catch(() => { sim.enemy.hp = 0; });
    s.clear();
    await d.wait(2300);
  });
}

export async function ending(s: Stage): Promise<void> {
  const { d } = s;
  await s.load(async () => {
    await J.goto(d, 'ending');
    const scene = d.g.scenes.current as unknown as { update(dt: number, t: number): void };
    for (let t = 0; t < 13.6; t += 0.05) scene.update(0.05, 0); // straight to the audit beat
  });
  await s.shot('audit', async () => {
    s.show('notice');
    await d.wait(s.holdMs('notice') + 700);
  });
  await s.shot('end', async () => {
    s.clear();
    s.endCard();
    await d.wait(s.holdMs('card'));
  });
}
