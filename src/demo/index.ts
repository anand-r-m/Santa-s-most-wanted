/**
 * Demo video mode (its own chunk, only loaded with ?demo).
 *   ?demo=1         play by hand: invisible god mode, frozen dawn, ` = jump menu
 *   ?demo=autoplay  the scripted trailer. &cut=short, &chapter=<id>[,<id>], &rec=1 (waits for tools/record-demo)
 */
import './demo.css';
import type { BotGame } from '../debug/bot/types';
import { shimPointerCapture } from '../debug/bot/input';
import { h } from '../ui/root';
import { PROGRESSION } from '../systems/progressionConfig';
import { coldOpen, goal, story } from './chapters/opening';
import { deliver } from './chapters/deliver';
import { duel } from './chapters/duel';
import { boss, ending } from './chapters/finale';
import { sneak } from './chapters/sneak';
import { levelUp, world } from './chapters/world';
import { seedRandom, type DemoMode } from './flags';
import { mountJumpMenu } from './jumpMenu';
import { SCRIPT } from './script';
import { Stage, type Mark } from './stage';

const PLAY: Record<string, (s: Stage) => Promise<void>> = { cold_open: coldOpen, story, goal, sneak, deliver, duel, level_up: levelUp, world, boss, ending };

/** What tools/record-demo reads. */
export interface DemoApi { state: 'loading' | 'ready' | 'running' | 'done' | 'error'; error: string; marks: Mark[]; begin(): void }

export async function startDemo(g: BotGame, mode: DemoMode): Promise<void> {
  shimPointerCapture();
  const q = g.ctx.params, T = PROGRESSION.text.home;
  const short = q.get('cut') === 'short';
  const s = new Stage(g, SCRIPT, short, [T.title1, T.title2, T.subtitle]);
  if (mode === 'menu') {
    s.input.root.remove();
    return mountJumpMenu(s.d, (on) => (s.safe = on));
  }

  const wanted = q.get('chapter')?.split(',');
  const chapters = SCRIPT.chapters.filter((c) => PLAY[c.id] && (wanted ? wanted.includes(c.id) : !short || c.short));
  document.body.classList.add('demo-auto');
  let begin!: () => void;
  const started = new Promise<void>((r) => (begin = r));
  const api: DemoApi = { state: 'loading', error: '', marks: s.marks, begin: () => begin() };
  (window as unknown as { __demo: DemoApi }).__demo = api;

  s.logo();
  await s.d.until(() => !s.d.find('.loading') && g.scenes.current, 90000, 'the game to load');
  api.state = 'ready';
  if (q.has('rec')) g.bus.emit('settings:changed', { musicVolume: 0 }); // the recorder mixes the music in, so cuts don't chop it
  else {
    // By hand: a click gives sound and fullscreen; without one it starts by itself.
    const tip = h('div', { class: 'demo-start' }, 'Click for sound and fullscreen');
    s.o.root.append(tip);
    window.addEventListener('pointerdown', () => { void document.documentElement.requestFullscreen?.().catch(() => undefined); setTimeout(begin, 1200); }, { once: true });
    setTimeout(begin, 6000);
    void started.then(() => tip.remove());
  }
  await started;
  s.begin();
  api.state = 'running';
  try {
    for (const c of chapters) {
      seedRandom(SCRIPT.seed);
      s.start(c);
      await PLAY[c.id]!(s);
    }
    s.mark('end');
    api.state = 'done';
  } catch (e) {
    api.error = e instanceof Error ? (e.stack ?? e.message) : String(e);
    api.state = 'error';
    console.error('[demo]', e);
  }
}
