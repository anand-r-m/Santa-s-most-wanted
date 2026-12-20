/** Settings panel: volumes, reduce screen shake, fullscreen (desktop), and RESET PROGRESS (behind a confirm dialog) at the bottom. */
import { h } from '../root';
import { bindNav, hoverFocus } from './nav';
import { PROGRESSION } from '../../systems/progressionConfig';
import type { GameContext } from '../../scenes/Scene';

export interface SettingsHooks { onClose(): void; onReset(): void }

export function mountSettingsPanel(parent: HTMLElement, ctx: GameContext, hooks: SettingsHooks): { dispose(): void; /** Esc: closes the confirm dialog if one is open (true), else nothing. */ back(): boolean } {
  const T = PROGRESSION.text.settings;
  const offs: (() => void)[] = [];
  const wrap = h('div', { class: 'home-modal' });
  const panel = h('div', { class: 'kraft-panel settings-panel' }, h('div', { class: 'kraft-banner' }, T.title));
  const slider = (label: string, get: () => number, set: (v: number) => void): HTMLElement => {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(get() * 100)), class: 'set-range' });
    const val = h('span', { class: 'set-val' }, `${Math.round(get() * 100)}`);
    input.addEventListener('input', () => {
      val.textContent = input.value;
      set(Number(input.value) / 100);
    });
    hoverFocus(input);
    return h('label', { class: 'set-row' }, h('span', { class: 'set-label' }, label), input, val);
  };
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void, on = T.on, off = T.off): HTMLElement => {
    const b = h('button', { class: 'set-toggle', type: 'button' }, '');
    const paint = () => {
      b.textContent = get() ? on : off;
      b.classList.toggle('on', get());
    };
    b.addEventListener('click', () => {
      set(!get());
      paint();
    });
    paint();
    hoverFocus(b);
    return h('div', { class: 'set-row' }, h('span', { class: 'set-label' }, label), b);
  };
  const s = () => ctx.settings();
  panel.append(
    slider(T.music, () => s().musicVolume, (v) => ctx.bus.emit('settings:changed', { musicVolume: v })),
    slider(T.sfx, () => s().sfxVolume, (v) => ctx.bus.emit('settings:changed', { sfxVolume: v })),
    toggle(T.shake, () => s().reduceShake, (v) => ctx.bus.emit('settings:changed', { reduceShake: v })),
  );
  if (ctx.fullscreen.policy === 'button') {
    panel.append(toggle(T.fullscreen, () => document.fullscreenElement !== null, () => ctx.fullscreen.toggle(), T.exit, T.enter));
    // The browser flips fullscreen a moment later; repaint the label then.
    const repaint = () => panel.querySelectorAll('.set-toggle').forEach((_, i, all) => i === all.length - 1 && ((all[i] as HTMLElement).textContent = document.fullscreenElement ? T.exit : T.enter));
    document.addEventListener('fullscreenchange', repaint);
    offs.push(() => document.removeEventListener('fullscreenchange', repaint));
  }
  const reset = h('button', { class: 'btn set-reset', type: 'button' }, T.reset);
  hoverFocus(reset);
  reset.addEventListener('click', () => confirm());
  const close = h('button', { class: 'btn btn-kraft kraft-close', type: 'button' }, T.close);
  hoverFocus(close);
  close.addEventListener('click', hooks.onClose);
  panel.append(h('div', { class: 'set-danger' }, reset, h('span', { class: 'set-hint' }, T.resetHint)), close);
  wrap.append(panel);
  wrap.addEventListener('click', (e) => e.target === wrap && hooks.onClose());
  parent.append(wrap);
  let offNav = bindNav(() => panel);
  let dialog: HTMLElement | null = null;

  function confirm(): void {
    if (dialog) return;
    offNav();
    const yes = h('button', { class: 'btn btn-primary', type: 'button' }, T.yes);
    const no = h('button', { class: 'btn btn-kraft', type: 'button' }, T.no);
    for (const b of [yes, no]) hoverFocus(b);
    const d = h('div', { class: 'home-modal confirm' }, h('div', { class: 'kraft-panel confirm-panel' }, h('div', { class: 'confirm-title' }, T.confirmTitle), h('div', { class: 'confirm-body' }, T.confirmBody), h('div', { class: 'confirm-btns' }, no, yes)));
    dialog = d;
    parent.append(d);
    const dlg = d;
    const offDialogNav = bindNav(() => dlg, 2);
    const closeDialog = () => {
      offDialogNav();
      d.remove();
      dialog = null;
      offNav = bindNav(() => panel);
      reset.focus({ preventScroll: true });
    };
    no.addEventListener('click', closeDialog);
    yes.addEventListener('click', () => {
      offDialogNav();
      hooks.onReset();
    });
    no.focus({ preventScroll: true });
    offs.push(() => offDialogNav());
  }
  close.focus({ preventScroll: true });
  return {
    dispose: () => {
      offNav();
      for (const o of offs) o();
      dialog?.remove();
      wrap.remove();
    },
    back: () => {
      if (!dialog) return false;
      dialog.querySelector<HTMLElement>('.btn-kraft')?.click();
      return true;
    },
  };
}
