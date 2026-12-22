/** Cold open, the story, your goal. */
import * as J from '../jumps';
import type { Stage } from '../stage';
import { cast, park, place } from './kit';

export async function coldOpen(s: Stage): Promise<void> {
  const { d } = s;
  if (s.skips('dash')) {
    // The short cut opens on the home screen: a chase means nothing before you know the game.
    await s.load(async () => { await J.goto(d, 'home'); await d.wait(900); });
    return s.shot('home', () => d.wait(s.holdMs('title')));
  }
  let agent!: ReturnType<typeof cast>;
  await s.load(async () => {
    await J.region(d, 'r1_village');
    park(s);
    d.setup.calm(true);
    place(s, 28.2, 14.8);
    agent = cast(s, 'tax_agent', 25.2, 14.8, Math.PI / 2);
    await d.wait(900);
    void s.zoom(10.5, 0);
  });
  d.setup.calm(false);
  await s.shot('dash', async () => {
    s.leash = agent;
    void d.go(30, 14.8, { push: 0.5 });
    await d.until(() => agent.state === 'chase', 2500, 'the agent to spot Santa').catch(() => undefined);
    await d.wait(180);
    const run = d.go(36, 14.8, { timeoutMs: 2200 }).then(() => d.go(33, 21, { timeoutMs: 1500 }));
    await d.wait(120);
    await d.tap('dash');
    await d.wait(1000);
    await d.tap('dash');
    await run;
  });
  await s.shot('logo', async () => {
    s.logo();
    await d.wait(2200);
  });
}

export async function story(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => J.goto(d, 'intro'));
  await s.shot('intro', async () => {
    const t = d.stopwatch(), at = async (sec: number) => { while (d.on('intro') && t() < sec * 1000) await d.frame(); };
    // Times follow the intro's own beats (news, poster, cabin, leaving), minus what the chapter card covered.
    s.show('bounty');
    await at(3.1);
    s.clear();
    await at(5);
    s.show('wanted');
    await at(7.5);
    s.clear();
    await at(10.4);
    s.show('tired');
    await at(13.2);
    s.show('deliver');
    await at(17.4);
  });
}

export async function goal(s: Stage): Promise<void> {
  const { d } = s;
  await s.open(async () => {
    await J.region(d, 'r1_village');
    park(s);
    d.setup.calm(true);
    place(s, 26.5, 14.8);
    const h = d.exterior!.level.houses.find((x) => x.id === 'h2')!;
    s.anchors.set('chimney', () => ({ x: h.tile[0] + h.size[0] / 2, y: 5, z: h.tile[1] + h.size[1] / 2 }));
    await d.wait(500);
    await s.zoom(21, 0);
  });
  await s.shot('hud', async () => {
    const walk = d.go(23.4, 14.8, { push: 0.6 });
    await s.say('deliver');
    await walk;
    await s.say('chimney');
    const on = d.go(29.5, 14.8, { push: 0.6 });
    void s.zoom(12.8, 900); // the normal game view: the other houses are off screen now
    await s.say('arrows');
    await on;
    await s.say('gifts');
    await s.say('dawn');
  });
}
