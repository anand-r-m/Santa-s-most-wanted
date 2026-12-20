import type { EventBus } from '../core/events';
import type { InputMode } from '../core/input/mode';
import { h, type UIRoot } from './root';

/** Keyboard hint chip ("E — Deliver") for interact:prompt. On touch the contextual USE button is the prompt. */
export function mountPrompt(ui: UIRoot, bus: EventBus, mode: InputMode): () => void {
  const layer = ui.layer('interact-prompt');
  const key = h('span', { class: 'key' });
  const label = h('span', { class: 'prompt-label' });
  const chip = h('div', { class: 'prompt-chip' }, key, label);
  layer.append(chip);
  let shown = false;
  const sync = () => chip.classList.toggle('on', shown && mode.kind === 'keyboard');
  const offs = [
    bus.on('interact:prompt', (p) => {
      shown = p !== null;
      if (p) {
        key.textContent = p.key;
        label.textContent = p.label;
      }
      sync();
    }),
    mode.onChange(sync),
  ];
  return () => {
    for (const o of offs) o();
    layer.remove();
  };
}
