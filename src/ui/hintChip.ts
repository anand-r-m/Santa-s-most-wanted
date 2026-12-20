/** The tutorial chip: a short paper note at the bottom centre. Never blocks input; only its small "Skip tips" button is clickable. */
import type { Tutorial } from '../systems/tutorial';
import { h } from './root';

export function mountHintChip(t: Tutorial): () => void {
  const layer = h('div', { class: 'hint-chip-layer' });
  const chip = h('div', { class: 'hint-chip' });
  const text = h('span', { class: 'hint-chip-text' });
  const skip = h('button', { class: 'hint-chip-skip', type: 'button' }, t.cfg.skipLabel);
  skip.addEventListener('click', () => t.skip());
  skip.addEventListener('pointerdown', (e) => e.stopPropagation());
  chip.append(text, skip);
  layer.append(chip);
  document.body.append(layer);
  t.onShow = (s) => {
    if (s) text.textContent = s;
    chip.classList.toggle('on', s !== null);
  };
  return () => layer.remove();
}
