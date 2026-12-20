import { h, type UIRoot } from './root';

export interface LetterCardText { from: string; close: string }

/** The kid's letter as a paper card (handwriting font). Closes itself after `seconds`, or on tap / click. */
export function mountLetterCard(ui: UIRoot, text: LetterCardText): { show(body: string, from: string, seconds: number): void; hide(): void; dispose(): void } {
  const layer = ui.layer('letter-layer');
  const body = h('p', { class: 'letter-body' });
  const from = h('p', { class: 'letter-from' });
  const card = h('div', { class: 'letter-card', role: 'dialog' }, body, from, h('span', { class: 'letter-close' }, text.close));
  layer.append(card);
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    card.classList.remove('on');
  };
  card.addEventListener('pointerdown', hide);
  return {
    show(b, f, seconds) {
      body.textContent = b;
      from.textContent = `${text.from} ${f}`;
      card.classList.add('on');
      clearTimeout(timer);
      timer = window.setTimeout(hide, seconds * 1000);
    },
    hide,
    dispose() {
      clearTimeout(timer);
      layer.remove();
    },
  };
}
