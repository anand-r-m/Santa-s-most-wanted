/**
 * Wires the crash recorder, the silent-failure watchdogs, the fatal screen and WebGL context loss into the running game (main.ts).
 * Policy: an exception in the loop or a scene, or a watchdog → recorded + the fatal screen. Other window errors are recorded, and only
 * fatal when they come from our own code. A lost WebGL context pauses the game and usually comes back by itself.
 */
import type { EventBus } from '../events';
import type { Pause } from '../pause';
import type { View } from '../../render/renderer';
import type { Post } from '../../render/post';
import type { SceneManager } from '../../scenes/SceneManager';
import type { FlowState } from '../gameFlow';
import { mountContextOverlay, showCrashScreen } from '../../ui/crashScreen';
import { CRASH } from './config';
import { CrashRecorder, type FailureKind } from './recorder';
import { canvasIsFlat, opaqueCover } from './probe';
import { Watchdogs } from './watchdogs';

export interface CrashDeps {
  bus: EventBus;
  pause: Pause;
  view: View;
  post: Post;
  /** Filled in once they exist: errors during boot are recorded too. */
  scenes?: SceneManager;
  flow?: { state: FlowState };
}

export interface CrashGuard {
  readonly recorder: CrashRecorder;
  /** True once the fatal screen is up: the loop stops updating the game. */
  readonly dead: boolean;
  fail(kind: FailureKind, code: string, err: unknown): void;
  /** After every rendered frame. */
  frame(now: number): void;
}

/** Rejections browsers raise for harmless reasons (sound blocked before a tap, a fetch cancelled by leaving). */
const HARMLESS = new Set(['NotAllowedError', 'AbortError']);

const SCREENS: Record<string, string> = { arrest: '.arrest-screen', card: '.region-card', menu: '.pause-ui:not([hidden])' };

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export function installCrashGuard(d: CrashDeps): CrashGuard {
  const rec = new CrashRecorder(() => ({ flow: JSON.stringify(d.flow?.state.name === 'region' ? d.flow.state : d.flow?.state.name ?? 'boot'), scenes: d.scenes?.ids ?? [] }), CRASH.ring, storage());
  const dogs = new Watchdogs(CRASH.watchdog);
  let dead = false, hp = 1, dawn: number | null = null, change = 0, last = -1;
  const fail = (kind: FailureKind, code: string, err: unknown) => {
    if (!rec.report(kind, code, err)) return;
    console.error(`[crash] ${code}`, err);
    dead = true;
    d.pause.set('crash', true);
    showCrashScreen(CRASH.text, () => rec.log());
  };

  d.bus.tap = (k, p) => rec.event(k, p);
  d.bus.on('player:health', (h) => (hp = h.hp));
  d.bus.on('dawn:tick', (t) => (dawn = t.secondsLeft));
  d.bus.on('flow:state', () => {
    change++;
    hp = 1; // the next region announces its own
    dawn = null;
  });

  const loose = (code: string, err: unknown) => {
    if (err instanceof Error && HARMLESS.has(err.name)) return;
    const ours = err instanceof Error && (err.stack ?? '').includes(location.origin);
    if (ours) fail('error', code, err);
    else rec.report('error', code, err);
  };
  window.addEventListener('error', (e) => e.error && loose('window.onerror', e.error));
  window.addEventListener('unhandledrejection', (e) => loose('unhandledrejection', e.reason));

  // ---- WebGL context loss (iPhone memory pressure). three re-uploads everything by itself after a restore. ----
  let overlay: ReturnType<typeof mountContextOverlay> | null = null;
  let timer = 0;
  d.view.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // asks the browser to restore it
    if (overlay) return;
    rec.event('webgl:lost', {});
    d.pause.set('context', true);
    overlay = mountContextOverlay(CRASH.text);
    timer = window.setTimeout(() => overlay?.offerReload(), CRASH.context.restoreSeconds * 1000);
  });
  d.view.canvas.addEventListener('webglcontextrestored', () => {
    rec.event('webgl:restored', {});
    clearTimeout(timer);
    overlay?.remove();
    overlay = null;
    dogs.reset();
    d.pause.set('context', false);
  });

  let ids = '';
  return {
    recorder: rec,
    get dead() { return dead; },
    fail,
    frame(now) {
      const { scenes, flow } = d;
      if (dead || !scenes || !flow) return;
      if (last < 0) last = now;
      const dt = (now - last) / 1000;
      if (dt < CRASH.watchdog.sampleSeconds) return;
      last = now;
      const stack = scenes.ids;
      if (stack.join() !== ids) {
        ids = stack.join();
        change++;
      }
      const top = scenes.current;
      const gl = !!top?.three && !d.pause.has('context');
      const bad = dogs.step(Math.min(dt, 2), {
        flow: flow.state.name, scenes: stack, switching: scenes.busy, change, paused: d.pause.list(),
        shown: Object.keys(SCREENS).filter((k) => document.querySelector(SCREENS[k]!)),
        hp, dawn, controllable: top?.controllable?.() ?? null,
        triangles: gl ? d.post.sceneTriangles : null, flat: gl ? canvasIsFlat(d.view.canvas) : null, cover: opaqueCover(),
      });
      for (const b of bad) fail('watchdog', b.code, b.message);
    },
  };
}
