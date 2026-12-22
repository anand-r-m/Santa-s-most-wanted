/** Shared real-input flows the scenarios are built from. */
import type { Driver } from './driver';

/** Home → PLAY → (skip the intro) → in Region 1 with control. */
export async function playFromHome(d: Driver): Promise<void> {
  await d.until(() => d.flowName === 'home' && d.on('home'), 20000, 'the home screen');
  const fresh = d.g.progress.needsIntro;
  await d.click('.home-play');
  if (fresh) await d.click('.diff-start');
  await d.until(() => d.flowName === 'intro' || d.flowName === 'region', 8000, 'PLAY to leave home');
  if (d.flowName === 'intro') {
    await d.until(() => d.on('intro'), 15000, 'the intro scene');
    await d.click('.cine-skip');
  }
  await inExterior(d);
}

export async function inExterior(d: Driver): Promise<void> {
  await d.until(() => d.flowName === 'region' && d.scenes().join() === 'exterior', 25000, 'the exterior');
  await d.wait(600);
}

/** Santa answers the stick: try the four directions until he has moved. */
export async function expectControl(d: Driver): Promise<void> {
  const p = d.exterior!.player;
  for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const x = p.x, z = p.z;
    const t = d.stopwatch();
    while (t() < 700) {
      d.move(ax, ay);
      await d.frame();
    }
    d.stop();
    if (Math.hypot(p.x - x, p.z - z) > 0.6) return;
  }
  d.expect(false, 'Santa to move on input');
}

/** A tax agent next to Santa catches him; wait through the wipe and the VS card until the fight is live. */
export async function startDuel(d: Driver, type = 'tax_agent') {
  d.setup.freezeEnemies();
  const enemy = d.setup.spawnNearSanta(type);
  await d.until(() => d.on('duel'), 15000, 'the duel to start');
  await d.until(() => d.duel?.phase === 'fight', 8000, 'the fight (VS card done)');
  return enemy;
}

/** Walk up to the enemy and swing until the duel is decided. */
export async function fightUntilOver(d: Driver, timeoutMs = 30000): Promise<void> {
  const t = d.stopwatch();
  let next = 0;
  while (d.duel && d.duel.phase === 'fight') {
    const now = t();
    d.expect(now < timeoutMs, 'the duel to be won in time');
    const s = d.duel.state, p = d.duel.player;
    if (Math.hypot(s.ai.x - p.x, s.ai.z - p.z) > s.o.def.radius + 0.8) d.steer(s.ai.x, s.ai.z);
    else d.stop();
    if (now >= next) {
      next = now + 260;
      await d.tap('attack', 30);
    } else await d.frame();
  }
  d.stop();
}
