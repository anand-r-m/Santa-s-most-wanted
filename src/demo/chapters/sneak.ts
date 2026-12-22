/** Vision cones, being spotted, hiding, the red edge arrow, the livestreaming kid. */
import * as J from '../jumps';
import type { Stage } from '../stage';
import { cast, park, place } from './kit';

export async function sneak(s: Stage): Promise<void> {
  const { d } = s;
  let agent!: ReturnType<typeof cast>;
  const near = () => Math.hypot(agent.x - d.exterior!.player.x, agent.z - d.exterior!.player.z);
  await s.open(async () => {
    await J.region(d, 'r1_village');
    park(s);
    place(s, 35.5, 14.8);
    agent = cast(s, 'tax_agent', 25.2, 14.8, Math.PI / 2);
    s.anchors.set('cone', () => ({ x: agent.x + Math.sin(agent.facing) * 4, y: 0, z: agent.z + Math.cos(agent.facing) * 4 }));
  });

  await s.shot('cone', async () => {
    await d.go(33.3, 14.8, { push: 0.6 });
    await s.say('stay');
    const seen = () => agent.watcher.perception.awareness;
    await d.go(29, 14.8, { push: 0.7, stopWhen: () => seen() > 0.45 });
    s.show('amber');
    const back = d.go(36, 14.8);
    await d.wait(s.holdMs('amber'));
    await back;
  });

  await s.shot('spotted', async () => {
    agent.watcher.awareness.reset();
    agent.brain.standDown();
    s.leash = agent;
    place(s, 29, 14.8);
    agent.mover.x = 25.2;
    agent.mover.z = 14.8;
    agent.facing = Math.PI / 2;
    agent.brain.dispatch(d.exterior!.player.x, d.exterior!.player.z);
    await d.until(() => agent.state === 'chase', 4000, 'the agent to spot Santa').catch(() => undefined);
    s.show('run');
    const run = d.go(35.5, 15, { timeoutMs: 2500 }).then(() => d.go(33, 21.5, { timeoutMs: 2500 })).then(() => d.go(27, 21.5, { timeoutMs: 2500 }));
    await d.wait(350);
    await d.tap('dash');
    await d.wait(1200);
    d.g.bus.emit('wanted:add', { amount: 1, source: 'demo' });
    s.show('stars');
    await d.wait(s.holdMs('stars') * 0.5);
    await d.tap('dash');
    await d.wait(s.holdMs('stars') * 0.5);
    await run;
  });

  await s.shot('hide', async () => {
    await s.load(async () => {
      await J.region(d, 'r1_village');
      park(s);
      place(s, 19.5, 8.8);
      agent = cast(s, 'tax_agent', 19.5, 4.6);
      d.setup.calm(true);
      await d.wait(500);
      d.setup.calm(false);
      agent.brain.dispatch(19.5, 8.8);
    });
    s.show('behind');
    const run = d.go(14.5, 12.7, { timeoutMs: 3000, radius: 1 });
    await d.wait(500);
    await d.tap('dash');
    await run;
    d.setup.calm(true); // round the corner: the search comes up empty
    await d.wait(s.holdMs('behind'));
  });

  await s.shot('threat', async () => {
    await s.load(async () => {
      park(s);
      place(s, 24, 14.8);
      agent = cast(s, 'tax_agent', 6, 14.5);
      await d.wait(700);
      d.setup.calm(false);
    });
    agent.brain.dispatch(24, 14.8);
    void d.go(30, 14.8, { push: 0.7 });
    await d.wait(400);
    await s.say('red');
  });

  await s.shot('camera', async () => {
    await s.load(async () => {
      park(s);
      d.setup.calm(true);
      place(s, 32.5, 14.8);
      agent = cast(s, 'youtuber_kid', 27, 14.8, Math.PI / 2);
      s.anchors.set('kid', () => ({ x: agent.x, y: 0.8, z: agent.z }));
      await d.wait(600);
      agent.facing = Math.PI / 2;
      d.setup.calm(false);
    });
    await d.go(30.2, 14.8, { push: 0.8, stopWhen: () => near() < 3.4 });
    await s.say('kid');
    const away = d.go(36.5, 14.8);
    await d.tap('dash');
    await d.wait(900);
    d.stop();
    void away;
  });
}
