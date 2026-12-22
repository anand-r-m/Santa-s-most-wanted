import type { Input } from '../core/input/input';
import type { InputMode } from '../core/input/mode';
import type { Pause } from '../core/pause';
import type { UiText } from './uiText';
import { h } from './root';

/**
 * Global overlay above every scene: the "rotate your phone" screen (touch + portrait pauses the game).
 * The pause menu itself is ui/menus/pauseMenu.ts.
 */
export function mountSystemOverlays(pause: Pause, mode: InputMode, input: Input, text: UiText): () => void {
  const rotate = h('div', { class: 'sys-overlay rotate' },
    h('div', { class: 'rotate-icon' }, '📱'),
    h('div', { class: 'sys-title' }, text.rotate.title),
    h('div', { class: 'sys-body' }, text.rotate.body));
  rotate.hidden = true;
  document.body.append(rotate);

  const mq = window.matchMedia('(orientation: portrait)');
  const sync = () => {
    const portrait = mode.kind === 'touch' && mq.matches;
    pause.set('orientation', portrait);
  };
  const show = () => {
    rotate.hidden = !pause.has('orientation');
    input.releaseAll();
  };
  const offs = [pause.onReasons(show), mode.onChange(sync)];
  mq.addEventListener('change', sync);
  sync();
  return () => {
    for (const o of offs) o();
    mq.removeEventListener('change', sync);
    rotate.remove();
  };
}
