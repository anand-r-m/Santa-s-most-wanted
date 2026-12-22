/** Indoor HUD badge: how Santa is moving and how loud that is. */
import type { InputMode } from '../core/input/mode';
import { h, type UIRoot } from './root';

export function mountGaitBadge(ui: UIRoot, mode: InputMode, text: { tiptoe: string; walk: string; silent: string; loud: string }): { set(walking: boolean): void; dispose(): void } {
  const layer = ui.layer('gait-layer');
  const name = h('span', { class: 'gait-name' });
  const level = h('span', { class: 'gait-level' });
  const bars = h('span', { class: 'gait-bars' }, h('i'), h('i'), h('i'));
  const badge = h('div', { class: 'gait-badge' }, name, bars, level);
  layer.append(badge);
  const sync = () => badge.classList.toggle('touch', mode.kind === 'touch');
  sync();
  const off = mode.onChange(sync);
  let shown: boolean | null = null;
  const set = (walking: boolean) => {
    if (walking === shown) return;
    shown = walking;
    badge.dataset.gait = walking ? 'walk' : 'tiptoe';
    name.textContent = walking ? text.walk : text.tiptoe;
    level.textContent = walking ? text.loud : text.silent;
  };
  set(false);
  return { set, dispose: () => { off(); layer.remove(); } };
}
