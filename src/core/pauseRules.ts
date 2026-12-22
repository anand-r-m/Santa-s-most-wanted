import type { SceneId } from './events';
import type { Pause } from './pause';

/** Scenes where Esc / the pause button opens the pause menu. Menus, cinematics and the dawn screens have their own Esc. */
export const PAUSABLE_SCENES: readonly SceneId[] = ['exterior', 'interior', 'duel'];

/** The pause menu can open: a gameplay scene is on top and nothing else (arrest card, rotate screen…) already holds the pause. */
export function canOpenPause(scene: SceneId | undefined, pause: Pause): boolean {
  return scene !== undefined && PAUSABLE_SCENES.includes(scene) && !pause.paused;
}

/** Esc / the pause button: open or close the menu. Returns the new state. */
export function togglePauseMenu(scene: SceneId | undefined, pause: Pause): boolean {
  if (pause.has('menu')) {
    pause.set('menu', false);
    return false;
  }
  if (!canOpenPause(scene, pause)) return false;
  pause.set('menu', true);
  return true;
}

/** Pause reasons with their own screen above #ui: only these freeze the CSS animations of the game UI below. */
const FREEZING: readonly string[] = ['menu', 'orientation'];

/**
 * True when #ui's CSS animations must stand still (body.is-paused). The arrest screen and the "Dawn broke" card also pause the
 * game, but they live *inside* #ui: freezing them left the arrest camera flash opaque forever (a white screen, BUGS.md S01).
 */
export function freezesUi(pause: Pause): boolean {
  return FREEZING.some((r) => pause.has(r));
}

/** Pauses that are part of the show: the arrest report and the "Dawn broke" card keep their jingle, stamp and typewriter sounds; the first-house card keeps the music. */
const AUDIBLE: readonly string[] = ['arrest', 'card', 'house-card'];

export function silences(pause: Pause): boolean {
  return pause.list().some((r) => !AUDIBLE.includes(r));
}
