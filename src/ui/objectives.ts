import { h, type UIRoot } from './root';

export interface ObjectiveText { read: string; place: string; escape: string }
type Step = keyof ObjectiveText;
const ORDER: Step[] = ['read', 'place', 'escape'];

/** The interior objective chain under the dawn bar: "Read the letter → Place the gift → Escape up the chimney". */
export function mountObjectives(ui: UIRoot, text: ObjectiveText): { set(current: Step): void; dispose(): void } {
  const layer = ui.layer('objective-layer');
  const items = ORDER.map((k, i) => h('span', { class: 'objective', 'data-step': k }, h('span', { class: 'objective-n' }, String(i + 1)), h('span', { class: 'objective-t' }, text[k])));
  const chain = h('div', { class: 'objective-chain' });
  items.forEach((el, i) => {
    if (i > 0) chain.append(h('span', { class: 'objective-arrow', 'aria-hidden': 'true' }, '→'));
    chain.append(el);
  });
  layer.append(chain);
  const set = (current: Step) => {
    const at = ORDER.indexOf(current);
    items.forEach((el, i) => {
      el.dataset.state = i < at ? 'done' : i === at ? 'now' : 'todo';
      el.querySelector('.objective-n')!.textContent = i < at ? '✓' : String(i + 1);
    });
  };
  set('read');
  return { set, dispose: () => layer.remove() };
}
