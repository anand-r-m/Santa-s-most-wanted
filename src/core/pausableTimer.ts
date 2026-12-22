/**
 * setTimeout that stops while the game is paused (the pause menu, the rotate-phone screen…): a timer set before pausing fires
 * the same amount of *unpaused* time later. Gameplay timers use this so nothing advances behind the pause menu.
 */
import type { Pause } from './pause';

let source: Pause | null = null;

/** main.ts calls this once; without a source (tests, tools) the helper is a plain setTimeout. */
export function bindPausableTimers(p: Pause | null): void {
  source = p;
}

/** Returns a canceller. */
export function pausableTimeout(fn: () => void, ms: number): () => void {
  const pause = source;
  let left = Math.max(0, ms);
  let started = 0;
  let id: ReturnType<typeof setTimeout> | null = null;
  let off: (() => void) | null = null;
  const arm = () => {
    started = Date.now();
    id = setTimeout(() => {
      id = null;
      off?.();
      fn();
    }, left);
  };
  const disarm = () => {
    if (id === null) return;
    clearTimeout(id);
    id = null;
    left = Math.max(0, left - (Date.now() - started));
  };
  if (pause) off = pause.onChange((paused) => (paused ? disarm() : id === null && arm()));
  if (pause?.paused) {
    // Created while paused: starts counting on resume.
  } else arm();
  return () => {
    disarm();
    off?.();
    off = null;
    left = 0;
  };
}
