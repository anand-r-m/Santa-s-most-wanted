/** Easy / Normal / Hard: the card shown on a new game, and the same three buttons as a row in Settings. */
import { h } from '../root';
import { bindNav, hoverFocus } from './nav';
import { DIFFICULTY, type DifficultyId } from '../../systems/difficulty';

/** New Game: pick a level (the current one is preselected), then Start. */
export function mountDifficultyPicker(parent: HTMLElement, current: DifficultyId, onStart: (id: DifficultyId) => void, onClose: () => void): { dispose(): void } {
  const T = DIFFICULTY.text;
  let chosen = current;
  const cards = DIFFICULTY.levels.map((l) => {
    const b = h('button', { class: 'diff-card', type: 'button', 'data-difficulty': l.id },
      h('span', { class: 'diff-icon' }, l.icon), h('span', { class: 'diff-name' }, l.name), h('span', { class: 'diff-desc' }, l.desc));
    hoverFocus(b);
    b.addEventListener('click', () => pick(l.id));
    return b;
  });
  const pick = (id: DifficultyId) => {
    chosen = id;
    for (const c of cards) {
      c.classList.toggle('sel', c.dataset.difficulty === id);
      c.setAttribute('aria-pressed', String(c.dataset.difficulty === id));
    }
  };
  pick(current);
  const start = h('button', { class: 'btn btn-primary diff-start', type: 'button' }, T.start);
  hoverFocus(start);
  start.addEventListener('click', () => onStart(chosen));
  const panel = h('div', { class: 'kraft-panel diff-panel' }, h('div', { class: 'kraft-banner' }, T.title), h('div', { class: 'diff-cards' }, ...cards), h('div', { class: 'kraft-hint' }, T.hint), start);
  const wrap = h('div', { class: 'home-modal' }, panel);
  wrap.addEventListener('click', (e) => e.target === wrap && onClose());
  parent.append(wrap);
  const offNav = bindNav(() => panel);
  start.focus({ preventScroll: true });
  return { dispose: () => { offNav(); wrap.remove(); } };
}

export function difficultyRow(get: () => DifficultyId, put: (id: DifficultyId) => void): HTMLElement {
  const T = DIFFICULTY.text;
  const btns = DIFFICULTY.levels.map((l) => {
    const b = h('button', { class: 'set-toggle diff-opt', type: 'button', 'data-difficulty': l.id }, l.name);
    hoverFocus(b);
    b.addEventListener('click', () => { put(l.id); paint(); });
    return b;
  });
  const paint = () => btns.forEach((b) => b.classList.toggle('on', b.dataset.difficulty === get()));
  paint();
  return h('div', { class: 'set-row diff-row' }, h('span', { class: 'set-label' }, T.setting, h('span', { class: 'set-sub' }, T.settingHint)), h('span', { class: 'diff-opts' }, ...btns));
}
