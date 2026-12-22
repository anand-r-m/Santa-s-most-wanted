/**
 * Settings, shared by the home screen and the pause menu: volumes, reduce screen shake, tutorial hints, fullscreen (desktop),
 * replay intro, the controls reference, credits (home), the iPhone "Add to Home Screen" steps and RESET PROGRESS (behind a confirm).
 */
import { h } from '../root';
import { difficultyRow } from './difficultyPicker';
import { bindNav, hoverFocus } from './nav';
import { showConfirm, type ConfirmHandle } from '../menus/confirm';
import { mountControlsRef } from '../menus/controlsList';
import { MENUS } from '../../systems/menusConfig';
import { PROGRESSION } from '../../systems/progressionConfig';
import { detectPlatform } from '../../core/platform';
import type { SettingsPatch } from '../../core/events';
import type { GameContext } from '../../scenes/Scene';

export interface SettingsHooks {
  onClose(): void;
  onReset(): void;
  onReplayIntro(): void;
  /** The replay leaves a running night (pause menu): ask first. */
  confirmReplay?: boolean;
  /** Home screen only: roll the credits. */
  onCredits?(): void;
}

export interface SettingsHandle {
  dispose(): void;
  /** Esc: closes the topmost dialog / sub-panel if one is open (true), else false. */
  back(): boolean;
}

export function mountSettingsPanel(parent: HTMLElement, ctx: GameContext, hooks: SettingsHooks): SettingsHandle {
  const T = PROGRESSION.text.settings, M = MENUS.settings;
  const offs: (() => void)[] = [];
  const wrap = h('div', { class: 'home-modal' });
  const panel = h('div', { class: 'kraft-panel settings-panel' }, h('div', { class: 'kraft-banner' }, T.title));
  const s = () => ctx.settings();
  const set = (patch: SettingsPatch) => ctx.bus.emit('settings:changed', patch);

  const slider = (label: string, get: () => number, put: (v: number) => void): HTMLElement => {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(get() * 100)), class: 'set-range' });
    const val = h('span', { class: 'set-val' }, `${Math.round(get() * 100)}`);
    input.addEventListener('input', () => {
      val.textContent = input.value;
      put(Number(input.value) / 100);
    });
    hoverFocus(input);
    return h('label', { class: 'set-row' }, h('span', { class: 'set-label' }, label), input, val);
  };
  /** A label + one button: ON/OFF toggles and "Watch / View / Roll" actions share the look. */
  const row = (label: string, btnText: () => string, press: () => void, on?: () => boolean, hint?: string): { el: HTMLElement; paint(): void } => {
    const b = h('button', { class: 'set-toggle', type: 'button' }, '');
    const paint = () => {
      b.textContent = btnText();
      if (on) b.classList.toggle('on', on());
    };
    b.addEventListener('click', () => {
      press();
      paint();
    });
    paint();
    hoverFocus(b);
    const text = h('span', { class: 'set-label' }, label);
    if (hint) text.append(h('span', { class: 'set-sub' }, hint));
    return { el: h('div', { class: 'set-row' }, text, b), paint };
  };
  const toggle = (label: string, get: () => boolean, put: (v: boolean) => void, hint?: string) => row(label, () => (get() ? T.on : T.off), () => put(!get()), get, hint);

  const grid = h('div', { class: 'set-grid' });
  grid.append(
    toggle(T.shake, () => s().reduceShake, (v) => set({ reduceShake: v })).el,
    toggle(M.hints, () => s().showHints, (v) => set({ showHints: v }), M.hintsHint).el,
  );
  if (ctx.fullscreen.policy === 'button') {
    const fs = row(T.fullscreen, () => (document.fullscreenElement ? T.exit : T.enter), () => ctx.fullscreen.toggle());
    // The browser flips fullscreen a moment later: repaint then.
    document.addEventListener('fullscreenchange', fs.paint);
    offs.push(() => document.removeEventListener('fullscreenchange', fs.paint));
    grid.append(fs.el);
  }
  let dialog: ConfirmHandle | null = null;
  let sub: { dispose(): void } | null = null;
  let offNav = () => {};
  const rebind = () => { offNav(); offNav = bindNav(() => panel); };
  const ask = (text: Parameters<typeof showConfirm>[1], yes: () => void) => {
    if (dialog) return;
    offNav();
    dialog = showConfirm(parent, text, () => {
      dialog = null;
      yes();
    }, () => {
      dialog = null;
      rebind();
    });
  };
  const replay = row(M.replayIntro, () => M.replayIntroButton, () => (hooks.confirmReplay ? ask(MENUS.pause.introConfirm, hooks.onReplayIntro) : hooks.onReplayIntro()));
  const controls = row(M.controls, () => M.controlsButton, () => {
    if (sub) return;
    offNav();
    sub = mountControlsRef(parent, ctx.inputMode.kind, closeSub, (c) => bindNav(c));
  });
  grid.append(replay.el, controls.el);
  if (hooks.onCredits) grid.append(row(M.credits, () => M.creditsButton, hooks.onCredits).el);

  function closeSub(): void {
    sub?.dispose();
    sub = null;
    rebind();
  }

  panel.append(slider(T.music, () => s().musicVolume, (v) => set({ musicVolume: v })), slider(T.sfx, () => s().sfxVolume, (v) => set({ sfxVolume: v })), grid);
  panel.insertBefore(difficultyRow(() => s().difficulty, (difficulty) => set({ difficulty })), panel.children[1]!);
  const plat = detectPlatform();
  if (plat.ios) panel.append(h('div', { class: 'set-sound-note' }, M.soundNote));
  if (plat.ios && !plat.standalone) {
    panel.append(h('div', { class: 'set-ios' }, h('div', { class: 'set-ios-title' }, M.iosTitle), h('ol', {}, ...M.iosSteps.map((t) => h('li', {}, t)))));
  }
  const reset = h('button', { class: 'btn set-reset', type: 'button' }, T.reset);
  hoverFocus(reset);
  reset.addEventListener('click', () => ask({ title: T.confirmTitle, body: T.confirmBody, yes: T.yes, no: T.no }, hooks.onReset));
  const close = h('button', { class: 'btn btn-kraft kraft-close', type: 'button' }, T.close);
  hoverFocus(close);
  close.addEventListener('click', hooks.onClose);
  panel.append(h('div', { class: 'set-danger' }, reset, h('span', { class: 'set-hint' }, T.resetHint)), close);
  wrap.append(panel);
  wrap.addEventListener('click', (e) => e.target === wrap && hooks.onClose());
  parent.append(wrap);
  rebind();
  close.focus({ preventScroll: true });
  return {
    dispose: () => {
      offNav();
      for (const o of offs) o();
      dialog?.dispose();
      sub?.dispose();
      wrap.remove();
    },
    back: () => {
      if (dialog) {
        dialog.cancel();
        return true;
      }
      if (sub) {
        closeSub();
        return true;
      }
      return false;
    },
  };
}
