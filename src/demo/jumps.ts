/** Straight to any scene: used by the ` menu (?demo=1) and by the scripted chapters. */
import type { Driver } from '../debug/bot/driver';
import { enterRegion } from '../debug/bot/world';
import type { RegionResult } from '../systems/runStats';

export const result = (regionId = 'r1_village'): RegionResult => ({
  regionId, delivered: 5, total: 5, secondsLeft: 140, dawnSeconds: 360, right: 4, spotted: 1, woken: 1, duelsWon: 2, elves: 0,
  gifts: [{ houseId: 'h1', kid: 'Arjun', wantedId: 'telescope', gotId: 'socks', correct: false, line: 'Arjun wanted a telescope. Arjun got socks.' }],
});

export async function region(d: Driver, id: string): Promise<void> {
  // The camera visit to Krampus would take the first seconds.
  await enterRegion(d, id);
  if (id === 'r4_pole') await d.until(() => d.exterior!.northPole.introOver, 20000, 'the camera visit to Krampus');
  await d.wait(900);
}

export async function goto(d: Driver, to: 'home' | 'intro' | 'draft' | 'ending'): Promise<void> {
  if (d.flowName === to) d.g.bus.emit('scene:change', { to });
  else d.g.flow.dispatch({ type: 'goto', to });
  await d.until(() => d.on(to), 25000, to);
}

export async function summary(d: Driver): Promise<void> {
  d.g.flow.dispatch({ type: 'forceComplete', result: result() });
  await d.until(() => d.on('summary'), 20000, 'the summary');
}

/** Down the chimney of a house (the lock is opened if it has one). */
export async function house(d: Driver, id: string): Promise<void> {
  const e = d.exterior!, h = e.level.houses.find((x) => x.id === id)!;
  d.setup.calm(true);
  d.setup.placeSanta(h.tile[0] + h.size[0] / 2, h.tile[1] + h.size[1] + 0.6);
  await d.until(() => e.region.system.target?.id === id, 5000, `the prompt at ${id}`);
  await d.tap('interact');
  if (h.lock === 'riddle') await d.click('.rid-answer[data-correct="1"]');
  await d.until(() => d.on('interior') && d.interior!.flow.phase === 'sneak', 20000, 'inside');
}

export async function fight(d: Driver, type = 'tax_agent'): Promise<void> {
  const e = d.exterior!, p = e.player;
  e.duels.start(e.stealth.spawn(type, p.x + 1.5, p.z));
  await d.until(() => d.on('duel'), 20000, 'the duel');
}

export async function boss(d: Driver): Promise<void> {
  d.setup.calm(true);
  (d.exterior as unknown as { startKrampusBoss(): boolean }).startKrampusBoss();
  await d.until(() => d.on('duel'), 20000, 'the Krampus duel');
}
