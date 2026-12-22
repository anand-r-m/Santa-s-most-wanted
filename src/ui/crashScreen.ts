/** "Santa slipped on the ice": the friendly fatal screen, and the "graphics memory" overlay while the WebGL context is lost. Both sit on <body>. */
import { h } from './root';
import type { CrashConfig } from '../core/crash/config';

let shown = false;

/** Replaces whatever is on screen. Shown once; both buttons always work, even with the game loop dead. */
export function showCrashScreen(t: CrashConfig['text'], log: () => string): void {
  if (shown) return;
  shown = true;
  const home = h('button', { class: 'btn btn-primary', type: 'button' }, t.home);
  // A clean page load is the one recovery that always works; the save is already on disk.
  home.addEventListener('click', () => location.assign(import.meta.env.BASE_URL));
  const copy = h('button', { class: 'btn btn-kraft', type: 'button' }, t.copy);
  const out = h('textarea', { class: 'crash-log', readonly: '', rows: '6', 'aria-label': t.copy });
  out.hidden = true;
  copy.addEventListener('click', () => {
    const text = log();
    const manual = () => {
      out.hidden = false;
      out.value = text;
      out.select();
    };
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(text).then(() => { copy.textContent = t.copied; }, manual);
  });
  document.body.append(h('div', { class: 'crash-screen', role: 'alertdialog' },
    h('div', { class: 'crash-icon' }, '🎅🧊'), h('div', { class: 'crash-title' }, t.title), h('div', { class: 'crash-body' }, t.body), h('div', { class: 'crash-buttons' }, home, copy), out));
  home.focus({ preventScroll: true });
}

/** Overlay while the GPU context is gone. `offerReload` adds the button when it does not come back. */
export function mountContextOverlay(t: CrashConfig['text']): { offerReload(): void; remove(): void } {
  const box = h('div', { class: 'crash-screen context' }, h('div', { class: 'crash-icon' }, '❄️'), h('div', { class: 'crash-title' }, t.contextTitle), h('div', { class: 'crash-body' }, t.contextBody));
  document.body.append(box);
  let offered = false;
  return {
    offerReload() {
      if (offered) return;
      offered = true;
      const b = h('button', { class: 'btn btn-primary', type: 'button' }, t.contextReload);
      b.addEventListener('click', () => location.reload());
      box.append(b);
    },
    remove: () => box.remove(),
  };
}
