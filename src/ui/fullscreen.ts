import type { Input } from '../core/input/input';
import type { Pause } from '../core/pause';
import { detectPlatform, fullscreenPolicy, shouldShowIosTip, type FullscreenPolicy } from '../core/platform';
import type { UiText } from './uiText';
import { h } from './root';

const TIP_KEY = 'smw.iosTipDismissed';

function readFlag(k: string): boolean {
  try { return localStorage.getItem(k) === '1'; } catch { return false; }
}
function writeFlag(k: string): void {
  try { localStorage.setItem(k, '1'); } catch { /* private mode: tip may show again */ }
}

const ICON_ENTER = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICON_EXIT = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

export interface FullscreenControl {
  policy: FullscreenPolicy;
  toggle(): void;
  dispose(): void;
}

/**
 * Fullscreen per platform (policy in core/platform.ts). The fullscreen element is the whole page
 * (<html>) so the DOM UI overlays stay visible.
 *  - auto (Android): first touch enters fullscreen + tries a landscape lock; leaving it pauses the game and
 *    the next tap re-enters and resumes.
 *  - button (desktop): small top-right button + F key (via `toggle`).
 *  - none (iPhone / installed PWA): nothing, except the one-time "Add to Home Screen" tip on iOS tabs.
 */
export function mountFullscreen(pause: Pause, input: Input, text: UiText): FullscreenControl {
  const plat = detectPlatform();
  const policy = fullscreenPolicy(plat);
  const root = document.documentElement;
  const cleanups: (() => void)[] = [];
  const inFs = () => document.fullscreenElement !== null;

  const enter = (): void => {
    if (inFs()) return;
    root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        return o.lock?.('landscape');
      })
      .catch(() => { /* denied or unsupported: ignore */ });
  };
  const toggle = (): void => {
    if (policy === 'none') return;
    if (inFs()) void document.exitFullscreen().catch(() => undefined);
    else enter();
  };

  if (policy === 'auto') {
    const card = h('div', { class: 'sys-overlay fs-resume' },
      h('div', { class: 'sys-title' }, text.fullscreen.resumeTitle),
      h('div', { class: 'sys-body' }, text.fullscreen.resumeBody));
    card.hidden = true;
    document.body.append(card);
    let wasFs = false;
    // pointerup (not pointerdown) counts as a user activation for touch, which requestFullscreen needs.
    const onTap = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      enter();
      pause.set('fullscreen', false);
    };
    const onChange = () => {
      if (inFs()) {
        wasFs = true;
        pause.set('fullscreen', false);
      } else if (wasFs) {
        input.releaseAll();
        pause.set('fullscreen', true);
      }
    };
    const offPause = pause.onReasons(() => { card.hidden = !pause.has('fullscreen') || pause.has('orientation'); });
    window.addEventListener('pointerup', onTap, true);
    document.addEventListener('fullscreenchange', onChange);
    cleanups.push(offPause, () => {
      window.removeEventListener('pointerup', onTap, true);
      document.removeEventListener('fullscreenchange', onChange);
      card.remove();
    });
  } else if (policy === 'button') {
    const btn = h('button', { class: 'fs-btn', type: 'button' });
    const sync = () => {
      btn.innerHTML = inFs() ? ICON_EXIT : ICON_ENTER;
      btn.title = btn.ariaLabel = inFs() ? text.fullscreen.exit : text.fullscreen.enter;
    };
    sync();
    btn.addEventListener('click', toggle);
    document.addEventListener('fullscreenchange', sync);
    document.body.append(btn);
    cleanups.push(() => { document.removeEventListener('fullscreenchange', sync); btn.remove(); });
  }

  if (shouldShowIosTip(plat, readFlag(TIP_KEY))) {
    const ok = h('button', { class: 'ios-tip-ok', type: 'button' }, text.iosTip.dismiss);
    const tip = h('div', { class: 'ios-tip' }, h('span', {}, text.iosTip.text), ok);
    ok.addEventListener('click', () => {
      writeFlag(TIP_KEY);
      tip.remove();
    });
    document.body.append(tip);
    cleanups.push(() => tip.remove());
  }

  return { policy, toggle, dispose: () => cleanups.forEach((c) => c()) };
}
