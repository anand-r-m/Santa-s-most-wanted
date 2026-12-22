/**
 * Arrest / game over screen per board 23 (SysArrest): a stamped G.A.S.T. document on a cell-bar backdrop.
 * Sequence: camera flash (80 ms) → report slides up → ARRESTED stamp thump + shake → typewriter charge.
 * Appeal (Retry) restarts the region; Accept fate goes to the map (M8: restarts for now).
 */
import { h, type UIRoot } from './root';
import type { ArrestConfig } from './arrestData';
import { MUGSHOT_SVG } from './arrestArt';
import { uiSfx } from './audioHooks';

export interface ArrestReport {
  arrestedBy: string;
  location: string;
  time: string;
  charge: string;
  /** Optional second count from whoever else raised the alarm (the kid's stream, the camera). */
  extra?: string;
}

export function showArrest(ui: UIRoot, cfg: ArrestConfig, r: ArrestReport, onRetry: () => void, onQuit: () => void): () => void {
  const L = cfg.labels;
  const layer = ui.layer('arrest-layer');
  const row = (k: string, val: string) => h('div', { class: 'arrest-row' }, h('span', { class: 'arrest-key' }, k), h('span', { class: 'arrest-val' }, val));
  const typed = h('div', { class: 'arrest-charge-text' });
  const retry = h('button', { class: 'btn btn-gast arrest-retry', type: 'button' }, cfg.retry);
  const quit = h('button', { class: 'btn arrest-quit', type: 'button' }, cfg.quit);
  const mug = h('div', { class: 'arrest-mug' });
  mug.innerHTML = MUGSHOT_SVG(cfg.placard[0], cfg.placard[1]);
  const fields = h('div', { class: 'arrest-fields' },
    h('div', { class: 'arrest-form' }, cfg.form),
    h('div', { class: 'arrest-title' }, cfg.title),
    row(L.subject, cfg.subject),
    row(L.arrestedBy, r.arrestedBy),
    row(L.location, r.location),
    row(L.time, `${r.time}, ${cfg.date}`),
    h('div', { class: 'arrest-charge' }, h('div', { class: 'arrest-charge-lbl' }, L.charge), typed),
    ...(r.extra ? [h('div', { class: 'arrest-extra' }, h('span', { class: 'arrest-key' }, L.extra), h('span', {}, r.extra))] : []),
    h('div', { class: 'arrest-buttons' }, retry, quit));
  const stamp = h('div', { class: 'arrest-stamp' }, cfg.stamp);
  const paper = h('div', { class: 'arrest-paper' }, h('div', { class: 'arrest-tape' }), mug, fields, stamp);
  const flash = h('div', { class: 'arrest-flash' });
  const screen = h('div', { class: 'arrest-screen' }, h('div', { class: 'arrest-bars' }), h('div', { class: 'arrest-sheet' }, paper), flash);
  layer.append(screen);

  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  at(420, () => flash.remove()); // the fade is a CSS animation; the screen must never stay covered if it doesn't run
  at(20, () => screen.classList.add('in'));
  at(700, () => { screen.classList.add('stamped'); uiSfx('stamp'); });
  let i = 0;
  const type = () => {
    i++;
    typed.textContent = r.charge.slice(0, i);
    if (i % 3 === 0) uiSfx('type_tick');
    if (i < r.charge.length) at(22, type);
    else retry.focus();
  };
  at(950, type);

  let done = false;
  const finish = (fn: () => void) => () => {
    if (done) return;
    done = true;
    fn();
  };
  retry.addEventListener('click', finish(onRetry));
  quit.addEventListener('click', finish(onQuit));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === 'r' || e.key === 'R') finish(onRetry)();
  };
  window.addEventListener('keydown', onKey);
  return () => {
    for (const t of timers) clearTimeout(t);
    window.removeEventListener('keydown', onKey);
    layer.remove();
  };
}
