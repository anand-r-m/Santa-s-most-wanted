/** A small yes / no dialog on top of a menu (reset progress, restart, quit…). Keyboard: arrows + Enter, Esc = no (the owner calls `cancel`). */
import { h } from '../root';
import { bindNav, hoverFocus } from '../home/nav';
import type { ConfirmText } from '../../systems/menusConfig';

export interface ConfirmHandle {
  /** Close without choosing (Esc). Runs `onNo`. */
  cancel(): void;
  /** Remove the dialog silently. */
  dispose(): void;
}

export function showConfirm(parent: HTMLElement, text: ConfirmText, onYes: () => void, onNo: () => void): ConfirmHandle {
  const yes = h('button', { class: 'btn btn-primary', type: 'button' }, text.yes);
  const no = h('button', { class: 'btn btn-kraft', type: 'button' }, text.no);
  for (const b of [yes, no]) hoverFocus(b);
  const panel = h('div', { class: 'kraft-panel confirm-panel' }, h('div', { class: 'confirm-title' }, text.title), h('div', { class: 'confirm-body' }, text.body), h('div', { class: 'confirm-btns' }, no, yes));
  const dlg = h('div', { class: 'home-modal confirm' }, panel);
  parent.append(dlg);
  const offNav = bindNav(() => dlg, 2);
  let open = true;
  const dispose = () => {
    if (!open) return;
    open = false;
    offNav();
    dlg.remove();
  };
  no.addEventListener('click', () => {
    dispose();
    onNo();
  });
  yes.addEventListener('click', () => {
    dispose();
    onYes();
  });
  no.focus({ preventScroll: true });
  return { cancel: () => no.click(), dispose };
}
