/** The first-house card. Holds the game (and the dawn clock) paused until "Got it", Enter / E / Space or a tap. */
import type { Input } from '../core/input/input';
import type { Pause } from '../core/pause';
import { h, type UIRoot } from './root';

export const HOUSE_CARD_PAUSE = 'house-card';
const CLOSE_KEYS: readonly string[] = ['Enter', 'NumpadEnter', 'KeyE', 'Space'];

export function showHouseCard(ui: UIRoot, input: Input, pause: Pause, text: { title: string; body: string; button: string }): () => void {
  const layer = ui.layer('house-card-layer interactive');
  const ok = h('button', { class: 'btn btn-primary house-card-ok', type: 'button' }, text.button);
  layer.append(h('div', { class: 'house-card' }, h('div', { class: 'house-card-title' }, text.title), h('p', { class: 'house-card-body' }, text.body), ok));
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    window.removeEventListener('keydown', onKey);
    layer.remove();
    // The press that closed the card must not act in the room.
    input.consume();
    pause.set(HOUSE_CARD_PAUSE, false);
  };
  const onKey = (e: KeyboardEvent) => {
    // Something else on top (rotate screen…) keeps the card open.
    if (e.repeat || !CLOSE_KEYS.includes(e.code) || pause.list().some((r) => r !== HOUSE_CARD_PAUSE)) return;
    e.preventDefault();
    close();
  };
  window.addEventListener('keydown', onKey);
  layer.addEventListener('click', close);
  pause.set(HOUSE_CARD_PAUSE, true);
  ok.focus({ preventScroll: true });
  return close;
}
