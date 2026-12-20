import type { Input } from '../core/input/input';
import type { InputMode } from '../core/input/mode';
import type { Pause } from '../core/pause';
import type { UiText } from './uiText';
import { h } from './root';

/**
 * Global overlays that live above every scene: the "rotate your phone" screen (touch + portrait pauses
 * the game) and a minimal pause card for Esc / the touch pause button. The full pause menu is M13.
 */
export function mountSystemOverlays(pause: Pause, mode: InputMode, input: Input, text: UiText): () => void {
  const rotate = h('div', { class: 'sys-overlay rotate' },
    h('div', { class: 'rotate-icon' }, '📱'),
    h('div', { class: 'sys-title' }, text.rotate.title),
    h('div', { class: 'sys-body' }, text.rotate.body));
  const resume = h('button', { class: 'btn btn-primary', type: 'button' }, text.paused.resume);
  const card = h('div', { class: 'sys-overlay paused' },
    h('div', { class: 'sys-card' },
      h('div', { class: 'sys-title' }, text.paused.title),
      h('div', { class: 'sys-body' }, text.paused.body),
      resume));
  rotate.hidden = card.hidden = true;
  document.body.append(rotate, card);

  const mq = window.matchMedia('(orientation: portrait)');
  const sync = () => {
    const portrait = mode.kind === 'touch' && mq.matches;
    pause.set('orientation', portrait);
  };
  const show = () => {
    rotate.hidden = !pause.has('orientation');
    card.hidden = !pause.has('menu') || pause.has('orientation');
    input.releaseAll();
  };
  resume.addEventListener('click', () => pause.set('menu', false));
  const offs = [pause.onChange(show), mode.onChange(sync)];
  mq.addEventListener('change', sync);
  sync();
  return () => {
    for (const o of offs) o();
    mq.removeEventListener('change', sync);
    rotate.remove();
    card.remove();
  };
}
