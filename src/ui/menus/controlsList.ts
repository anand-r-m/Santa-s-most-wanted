/** The controls list, keyboard OR touch depending on the device (data/menus.json `controls`). Used by How to play and the settings reference. */
import { h } from '../root';
import { MENUS } from '../../systems/menusConfig';
import type { InputKind } from '../../core/input/mode';

export function controlsList(kind: InputKind): HTMLElement {
  const C = MENUS.controls;
  if (kind === 'touch') {
    return h('div', { class: 'ctl-list touch' }, ...C.touch.map((r) => h('div', { class: 'ctl-row' }, h('span', { class: 'ctl-icon' }, r.icon), h('span', { class: 'ctl-label' }, r.label))));
  }
  return h('div', { class: 'ctl-list keys' }, ...C.keyboard.map((r) =>
    h('div', { class: 'ctl-row' }, h('span', { class: 'ctl-keys' }, ...r.keys.map((k) => h('span', { class: 'key' }, k))), h('span', { class: 'ctl-label' }, r.label))));
}

/** Full controls reference modal (opened from settings). Shows the active scheme first, the other one below. */
export function mountControlsRef(parent: HTMLElement, kind: InputKind, onClose: () => void, bind: (container: () => HTMLElement | null) => () => void): { dispose(): void } {
  const C = MENUS.controls;
  const close = h('button', { class: 'btn btn-kraft kraft-close', type: 'button', 'data-nav': '' }, C.close);
  close.addEventListener('click', onClose);
  const order: InputKind[] = kind === 'touch' ? ['touch', 'keyboard'] : ['keyboard', 'touch'];
  const body = h('div', { class: 'ctl-groups' }, ...order.map((k) => h('div', { class: 'ctl-group' }, h('div', { class: 'ctl-title' }, k === 'touch' ? C.touchTitle : C.keyboardTitle), controlsList(k))));
  const panel = h('div', { class: 'kraft-panel controls-panel' }, h('div', { class: 'kraft-banner' }, C.title), body, close);
  const wrap = h('div', { class: 'home-modal confirm' }, panel);
  wrap.addEventListener('click', (e) => e.target === wrap && onClose());
  parent.append(wrap);
  const offNav = bind(() => panel);
  close.focus({ preventScroll: true });
  return { dispose: () => { offNav(); wrap.remove(); } };
}
