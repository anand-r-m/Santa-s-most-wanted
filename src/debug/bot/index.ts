/**
 * The playtest bot (?bot=1, dev / `--mode bot` builds only). Exposes `window.__bot` for tools/bot/run.mjs;
 * by hand: ?bot=1&scenario=duel-loss,duel-win (or `all`), or `await __bot.run('duel-loss')` in the console.
 */
import { startChaos } from './chaos';
import { crashApi, Driver } from './driver';
import { shimPointerCapture } from './input';
import { SCENARIOS } from './scenarios';
import type { BotGame, Resources, RunResult } from './types';

export interface BotApi {
  scenarios: { id: string; name: string; save?: string; extra?: boolean }[];
  /** Resolves when the loading screen is gone. */
  ready(): Promise<boolean>;
  run(id: string): Promise<RunResult>;
  /** Fresh game on the home screen, then the resource counts (compare between cycles for leaks). */
  rest(): Promise<Resources>;
}

export function startBot(g: BotGame): void {
  shimPointerCapture();
  const d = new Driver(g);

  const ready = async () => {
    await d.until(() => !d.find('.loading') && g.scenes.current, 90000, 'the game to finish loading');
    if (d.find('.ios-tip-ok')) await d.click('.ios-tip-ok');
    return true;
  };

  const run = async (id: string): Promise<RunResult> => {
    const s = SCENARIOS.find((x) => x.id === id);
    if (!s) throw new Error(`unknown scenario "${id}"`);
    const t0 = performance.now();
    d.errors.length = 0;
    crashApi()?.clear();
    d.current = 'boot';
    d.note = '';
    let error: string | undefined;
    let frames = 0;
    let raf = requestAnimationFrame(function count() {
      frames++;
      raf = requestAnimationFrame(count);
    });
    try {
      await ready();
      await s.run(d);
    } catch (e) {
      error = e instanceof Error ? (e.stack ?? e.message) : String(e);
    } finally {
      d.releaseAll();
      cancelAnimationFrame(raf);
    }
    return { id, ok: !error, step: d.current, error, ms: Math.round(performance.now() - t0), fps: Math.round((frames * 1000) / Math.max(1, performance.now() - t0)), failures: [...d.failures()], errors: [...d.errors], note: d.note, state: d.state(), crashLog: crashApi()?.log() ?? '' };
  };

  const rest = async () => {
    d.setup.freshHome();
    await d.until(() => d.flowName === 'home' && d.on('home'), 20000, 'the home screen');
    await d.wait(1500); // the reveal veil, toasts and timers from the previous night
    return d.sample();
  };

  const bot: BotApi = { scenarios: SCENARIOS.map(({ id, name, save, extra }) => ({ id, name, save, extra })), ready, run, rest };
  (window as unknown as { __bot: BotApi }).__bot = bot;

  const seed = new URLSearchParams(location.search).get('chaos');
  if (seed !== null) void startChaos(d, { seed: Number(seed) || 1, ready });

  const wanted = new URLSearchParams(location.search).get('scenario');
  if (wanted) void (async () => {
    for (const id of wanted === 'all' ? SCENARIOS.filter((s) => !s.extra).map((s) => s.id) : wanted.split(',')) {
      await ready();
      await rest();
      const r = await run(id);
      console.info(`[bot] ${r.ok ? 'PASS' : 'FAIL'} ${id} (${r.ms} ms)${r.ok ? '' : ` at "${r.step}": ${r.error}`}`);
    }
  })();
}
