/** Caught → duel → Reindeer Stampede → gift-wrapped; then the other way: the arrest report. */
import * as J from '../jumps';
import type { Stage } from '../stage';
import { cast, park, place } from './kit';

/** Swing at the enemy, closing the distance, for a while. */
export async function brawl(s: Stage, ms: number, stop: () => boolean = () => false): Promise<void> {
  const { d } = s, t = d.stopwatch();
  let next = 0;
  while (t() < ms && d.duel?.phase === 'fight' && !stop()) {
    const { ai, o } = d.duel.state, p = d.duel.player;
    if (Math.hypot(ai.x - p.x, ai.z - p.z) > o.def.radius + 0.8) d.steer(ai.x, ai.z);
    else d.stop();
    if (t() >= next) {
      next = t() + 260;
      await d.tap('attack', 30);
    } else await d.frame();
  }
  d.stop();
}

/** Dash through the attack that is winding up (slow motion makes the timing readable). */
export async function dodge(s: Stage): Promise<void> {
  const { d } = s, ai = d.duel!.state.ai, p = d.duel!.player;
  s.timeScale = 0.35;
  await d.until(() => ai.state !== 'windup' || ai.windupProgress > 0.86, 6000, 'the end of the wind-up');
  d.steer(2 * ai.x - p.x + 1.2, 2 * ai.z - p.z + 1.2); // through him and out the other side
  await d.frame();
  await d.tap('dash');
  await d.wait(350);
  s.timeScale = 1;
  await d.wait(200);
  d.stop();
}

export async function duel(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => {
    await J.region(d, 'r1_village');
    park(s);
    d.setup.calm(true);
    place(s, 30, 14.8);
    cast(s, 'tax_agent', 25.4, 14.8, Math.PI / 2);
    await d.wait(500);
  });

  await s.shot('fight', async () => {
    d.setup.calm(false);
    const agent = d.exterior!.stealth.enemies.at(-1)!;
    agent.brain.dispatch(30, 14.8);
    s.show('caught');
    await d.go(34, 14.8, { push: 0.6, timeoutMs: 1800, stopWhen: () => agent.state === 'chase' });
    if (!d.on('duel')) d.exterior!.duels.start(agent);
    await d.until(() => d.on('duel'), 9000, 'the duel');
    await d.until(() => d.duel?.phase === 'fight', 8000, 'the VS card to end');
    s.clear();
    const sim = d.duel!.state, ai = sim.ai;
    sim.enemy.hp = sim.enemy.maxHp;

    await d.until(() => ai.state === 'windup' && ai.windupProgress > 0.25, 8000, 'an attack');
    await s.freeze('telegraph');
    s.show('dodge');
    await dodge(s);
    await d.wait(500);
    s.show('combo');
    await brawl(s, 1700, () => sim.enemy.hp <= sim.enemy.maxHp * 0.6);
    s.show('ability');
    for (const a of ['ability1', 'ability2', 'ability3'] as const) {
      await d.tap(a, 80);
      await d.wait(720);
    }
    sim.enemy.hp = Math.max(sim.enemy.hp, 3);
    sim.spirit.value = Math.max(sim.spirit.value, 0.7);
    s.show('spirit');
    await d.wait(700);
    sim.spirit.value = 1;
    await d.wait(s.holdMs('spirit') - 700);
    s.show('stampede');
    sim.enemy.hp = 1;
    await d.tap('super', 120);
    await d.until(() => d.duel?.phase === 'end', 6000, 'the win').catch(() => undefined);
    await d.until(() => d.on('exterior'), 9000, 'the village');
    await s.say('wrap');
  });

  await s.shot('arrest', async () => {
    await s.load(async () => {
      await J.region(d, 'r1_village');
      park(s);
      await J.fight(d);
      await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight');
    });
    const sim = d.duel!.state;
    s.show('lose');
    await d.until(() => sim.ai.state === 'active', 4000, 'a hit').catch(() => undefined);
    await d.wait(200);
    s.safe = false;
    sim.o.health.god = false;
    sim.o.health.hp = 0;
    await d.until(() => d.find('.arrest-screen.stamped'), 9000, 'the arrest report');
    await s.say('report');
    // The charge is typed out letter by letter: quote it only once it has stopped growing.
    for (let was = ''; ; await d.wait(200)) {
      const now = d.find('.arrest-charge-text')?.textContent ?? '';
      if (now && now === was) break;
      was = now;
    }
    await s.say('charge');
    s.safe = true;
    d.g.ctx.pause.set('arrest', false);
  });
}
