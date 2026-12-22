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
