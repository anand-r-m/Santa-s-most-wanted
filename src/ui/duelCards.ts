/** Duel DOM moments: the swirl wipe in/out and the VS card. Pure DOM. */
import { h, type UIRoot } from './root';
import type { DuelsConfig } from '../systems/duel/duelConfig';

/** A full-screen swirl that closes over the game (`cover`) and opens again (`uncover`). */
export class Wipe {
  private el: HTMLDivElement;
  private timer = 0;

  constructor(ui: UIRoot, private seconds: number) {
    const layer = ui.layer('duel-wipe-layer');
    this.el = h('div', { class: 'duel-wipe' });
    this.el.style.setProperty('--wipe', `${seconds}s`);
    layer.append(this.el);
  }

  /** Close the swirl; `done` fires when it is fully closed. */
  cover(done?: () => void): void {
    this.el.classList.remove('open');
    this.el.classList.add('closed');
    window.clearTimeout(this.timer);
    if (done) this.timer = window.setTimeout(done, this.seconds * 1000);
  }

  uncover(): void {
    window.clearTimeout(this.timer);
    this.el.classList.remove('closed');
    this.el.classList.add('open');
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.el.parentElement?.remove();
  }
}

export interface VsInfo {
  enemyName: string;
  enemyTitle: string;
}

/** "SANTA  VS  TAX AGENT — Senior Auditor, 14 years without a smile". Any tap / key skips. Returns a canceller. */
export function showVs(ui: UIRoot, text: DuelsConfig['text'], info: VsInfo, seconds: number, done: () => void): () => void {
  const layer = ui.layer('duel-vs-layer');
  const side = (cls: string, name: string, title: string) =>
    h('div', { class: `vs-side ${cls}` }, h('div', { class: 'vs-name' }, name), h('div', { class: 'vs-title' }, title));
  layer.append(
    h('div', { class: 'vs-card interactive' },
      side('santa', text.santaName, text.santaTitle),
      h('div', { class: 'vs-mid' }, text.vs),
      side('enemy', info.enemyName, info.enemyTitle),
      h('div', { class: 'vs-skip' }, text.skip)));
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    window.removeEventListener('keydown', finish, true);
    layer.remove();
    done();
  };
  const timer = window.setTimeout(finish, seconds * 1000);
  layer.addEventListener('pointerdown', finish);
  // Ignore the key that may still be held from the chase; skip on the next fresh press.
  window.addEventListener('keydown', finish, true);
  return () => {
    finished = true;
    window.clearTimeout(timer);
    window.removeEventListener('keydown', finish, true);
    layer.remove();
  };
}
