/** Levels panel: 4 compact region cards (icon, name, state, best rating stamp). Tap a card to play it. */
import { h } from '../root';
import { bindNav, hoverFocus } from './nav';
import { fmt, PROGRESSION } from '../../systems/progressionConfig';
import { isEnterable, REGIONS, regionStatus } from '../../systems/regions';
import type { Progress } from '../../core/progress';

export function mountLevelsPanel(parent: HTMLElement, progress: Progress, onPlay: (regionId: string) => void, onClose: () => void): () => void {
  const T = PROGRESSION.text.levels, R = PROGRESSION.rating;
  const wrap = h('div', { class: 'home-modal' });
  const panel = h('div', { class: 'kraft-panel levels-panel' }, h('div', { class: 'kraft-banner' }, T.title), h('div', { class: 'kraft-hint' }, T.hint));
  const grid = h('div', { class: 'levels-grid' });
  const done = progress.completed;
  for (const r of REGIONS) {
    const st = regionStatus(r, done);
    const ok = isEnterable(r, done);
    const best = progress.bestRating(r.id);
    const card = h('button', { class: `level-card ${st}`, type: 'button' },
      h('span', { class: 'lv-icon' }, r.icon),
      h('span', { class: 'lv-text' },
        h('span', { class: 'lv-night' }, fmt(T.night, { n: r.order })),
        h('span', { class: 'lv-name' }, r.name),
        h('span', { class: 'lv-state' }, st === 'completed' ? T.completed : st === 'next' ? T.available : st === 'soon' ? T.soon : T.locked)));
    if (best) {
      const stamp = h('span', { class: 'lv-stamp' }, R.labels[best]);
      stamp.style.color = R.colors[best];
      stamp.style.borderColor = R.colors[best];
      card.append(stamp);
    }
    hoverFocus(card);
    if (ok) card.addEventListener('click', () => onPlay(r.id));
    else {
      card.setAttribute('aria-disabled', 'true');
      card.addEventListener('click', () => {
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
      });
    }
    grid.append(card);
  }
  const close = h('button', { class: 'btn btn-kraft kraft-close', type: 'button' }, T.close);
  hoverFocus(close);
  close.addEventListener('click', onClose);
  panel.append(grid, close);
  wrap.append(panel);
  wrap.addEventListener('click', (e) => e.target === wrap && onClose());
  parent.append(wrap);
  const offNav = bindNav(() => panel, 2);
  (grid.querySelector<HTMLElement>('.level-card.next, .level-card.completed') ?? close).focus({ preventScroll: true });
  return () => {
    offNav();
    wrap.remove();
  };
}
