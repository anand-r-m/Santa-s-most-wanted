/** One clear card, 3 short panels (Outside / Inside / Duels) + the controls for the device in use. For judges who skip the tutorial. */
import { h } from '../root';
import { bindNav, hoverFocus } from '../home/nav';
import { controlsList } from './controlsList';
import { MENUS } from '../../systems/menusConfig';
import type { GameContext } from '../../scenes/Scene';
import { detectPlatform } from '../../core/platform';

export function mountHowToPlay(parent: HTMLElement, ctx: GameContext, onClose: () => void): { dispose(): void } {
  const T = MENUS.howto;
  const touch = () => ctx.inputMode.kind === 'touch';
  const cols = h('div', { class: 'howto-cols' });
  const controls = h('div', { class: 'howto-controls' });
  const paint = () => {
    cols.replaceChildren(...T.panels.map((p, i) =>
      h('div', { class: 'howto-panel' }, h('div', { class: 'howto-num' }, `${i + 1}`), h('div', { class: 'howto-icon' }, p.icon), h('div', { class: 'howto-title' }, p.title),
        h('ul', { class: 'howto-lines' }, ...p.lines.map((l) => h('li', {}, touch() ? l.touch : l.text))))));
    controls.replaceChildren(h('div', { class: 'howto-ctl-title' }, T.controlsTitle), controlsList(ctx.inputMode.kind));
  };
  paint();
  const offMode = ctx.inputMode.onChange(paint);
  const close = h('button', { class: 'btn btn-primary howto-close', type: 'button' }, T.close);
  hoverFocus(close);
  close.addEventListener('click', onClose);
  const note = detectPlatform().ios ? [h('div', { class: 'set-sound-note' }, T.soundNote)] : [];
  const panel = h('div', { class: 'kraft-panel howto-card' }, h('div', { class: 'kraft-banner' }, T.title), cols, controls, ...note, close);
  const wrap = h('div', { class: 'home-modal' }, panel);
  wrap.addEventListener('click', (e) => e.target === wrap && onClose());
  parent.append(wrap);
  const offNav = bindNav(() => panel);
  close.focus({ preventScroll: true });
  return { dispose: () => { offMode(); offNav(); wrap.remove(); } };
}
