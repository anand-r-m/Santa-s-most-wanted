/**
 * Chaos mode (?bot=1&chaos=<seed>, driven by tools/bot/chaos.mjs): seeded, random but plausible input, looping forever. The same seed
 * gives the same decisions; the game's own Math.random and frame timing still vary. `window.__chaos.poll()` reports progress.
 */
import type { Driver } from '../driver';
import type { Resources } from '../types';
import { deck, GOALS, type Plan } from './goals';
import { Hands } from './hands';
import { Journal, rand } from './log';
import { Player } from './play';

export interface ChaosOptions {
  seed: number;
  /** Resolves when the game is loaded. */
  ready(): Promise<unknown>;
}

export interface ChaosStatus {
  /** Bot loop iterations (heartbeat). */
  frames: number;
  /** Rendered frames per second since the last poll. */
  fps: number;
  goal: string;
  stopped: boolean;
  actions: string[];
  coverage: Record<string, number>;
  samples: Resources[];
  botErrors: string[];
  state: Record<string, unknown>;
}

/** Seconds of goals between two home-screen resource samples. */
const CYCLE_SECONDS = 50;

/** Counts what was really reached, from the screen and the bus. */
function watchCoverage(d: Driver, log: Journal): () => void {
  let duelRegion = '?', boss = false;
  d.g.bus.on('scene:pop', ({ result }) => {
    const outcome = (result as { outcome?: string } | undefined)?.outcome;
    if (outcome) log.hit(`${boss ? 'boss' : 'duel'}:${outcome}`);
  });
  d.g.bus.on('interior:enter', () => log.hit(`interior entered:${duelRegion}`));
  d.g.bus.on('interior:kidWoke', () => log.hit('kid woke'));
  d.g.bus.on('player:jumped', () => log.hit('rooftop jump'));
  d.g.bus.on('player:ferry', ({ riding }) => riding && log.hit('ferry ride'));
  d.g.bus.on('elf:rescued', () => log.hit('elf rescued'));
  const screens: Record<string, string> = {
    'arrest screen': '.arrest-screen', 'dawn card': '.region-card.fail', 'pause menu': '.pause-ui:not([hidden])', dialogue: '.dialogue-layer.on',
    riddle: '.riddle-layer.on', 'gift picker': '.gift-layer.on', letter: '.letter-layer.on', 'menu panel / confirm': '.home-modal',
  };
  const up = new Set<string>();
  let top = '';
  return () => {
    const s = d.g.flow.state;
    if (s.name === 'region') duelRegion = s.regionId;
    const now = `${d.g.scenes.current?.id ?? 'none'}${s.name === 'region' ? `@${s.regionId}` : ''}`;
    if (now !== top) log.hit(`scene:${(top = now)}`);
    if (d.duel) boss = !!(d.duel.state as { isBoss?: boolean }).isBoss;
    for (const [name, sel] of Object.entries(screens)) {
      if (!d.find(sel)) up.delete(name);
      else if (!up.has(name)) {
        up.add(name);
        log.hit(name === 'arrest screen' || name === 'dawn card' ? `${name}@${duelRegion}` : name);
      }
    }
  };
}

export async function startChaos(d: Driver, o: ChaosOptions): Promise<void> {
  const r = rand(o.seed), log = new Journal(), hands = new Hands(d, r, log), player = new Player(d, r, log, hands);
  const samples: Resources[] = [], botErrors: string[] = [];
  const failed = () => d.failures().length > 0;
  let frames = 0, stopped = false, rafs = 0, polled = performance.now();
  const count = () => {
    rafs++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  const fps = () => {
    const now = performance.now(), v = (rafs * 1000) / Math.max(1, now - polled);
    rafs = 0;
    polled = now;
    return v;
  };
  const status = (): ChaosStatus => ({ frames, fps: fps(), goal: log.goal, stopped, actions: log.actions, coverage: log.coverage, samples: samples.splice(0), botErrors: botErrors.splice(0), state: d.state() });
  (window as unknown as { __chaos: { poll(): ChaosStatus } }).__chaos = { poll: status };

  await o.ready();
  const cover = watchCoverage(d, log);
  const next = deck(r);

  const frame = async () => {
    await d.frame();
    frames++;
    hands.tick();
    cover();
  };

  /** A fresh save on the home screen, idle for a while, then the counts: like compared with like. */
  const rest = async () => {
    log.goal = 'rest';
    hands.release();
    hands.bias = {};
    d.g.bus.emit('flow:event', { type: 'goto', to: 'credits' });
    await d.wait(800);
    d.setup.freshHome();
    await d.until(() => d.flowName === 'home' && d.on('home'), 30000, 'the home screen');
    await d.wait(3000);
    samples.push(d.sample());
    log.hit('rest samples');
  };

  let plan: Plan = { target: () => null };
  let goalEnd = 0, restAt = 0;
  while (!failed()) {
    try {
      const now = performance.now();
      if (now >= restAt) {
        await rest();
        restAt = performance.now() + CYCLE_SECONDS * 1000;
        goalEnd = 0;
      }
      if (performance.now() >= goalEnd) {
        hands.release();
        hands.bias = {};
        if (d.exterior) {
          d.setup.god(false);
          d.setup.calm(false);
        }
        const name = next();
        log.goal = name;
        log.note('new goal');
        goalEnd = performance.now() + r.range(14000, 30000);
        if (name === 'home' || name === 'credits' || name === 'intro') goalEnd -= 8000;
        plan = { target: () => null };
        plan = await GOALS[name]!({ d, r, log, hands });
        log.hit(`goal:${name}`);
      }
      player.frame(plan);
      await frame();
    } catch (e) {
      if (failed()) break;
      // Usually the situation changed under a shortcut (a quit, an arrest…). Keep going with a new goal.
      const msg = e instanceof Error ? e.message : String(e);
      log.note(`bot: ${msg.slice(0, 200)}`);
      botErrors.push(`[${log.goal}] ${msg.slice(0, 300)}`);
      goalEnd = 0;
      await frame();
    }
  }
  hands.release();
  stopped = true;
}
