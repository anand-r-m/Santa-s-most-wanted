/** The run's results after the ending: a gift-wrap card with count-up rows and the overall rating stamp thumping in. "Roll credits ›" continues. */
import { h } from './root';
import type { RunTotals } from '../systems/runTotals';
import type { RatingConfig } from '../systems/rating';

export interface ResultsText { resultsKicker: string; resultsTitle: string; gifts: string; right: string; duels: string; elves: string; rating: string; continue: string }

export function mountEndingResults(layer: HTMLElement, text: ResultsText, totals: RunTotals, rating: RatingConfig, onContinue: () => void): () => void {
  const rows: [string, number][] = [[text.gifts, totals.delivered], [text.right, totals.right], [text.duels, totals.duelsWon], [text.elves, totals.elves]];
  const vals = rows.map(([label]) => ({ label, el: h('span', { class: 'er-val' }, '0') }));
  const stamp = h('div', { class: 'er-stamp' });
  if (totals.rating) {
    stamp.style.color = stamp.style.borderColor = rating.colors[totals.rating];
    stamp.append(...rating.stamp[totals.rating].split('\n').flatMap((l, i) => (i ? [h('br'), l] : [l])));
  }
  const go = h('button', { class: 'btn btn-primary er-go interactive', type: 'button' }, text.continue);
  const card = h('div', { class: 'er-card' },
    h('div', { class: 'er-ribbon' }),
    h('div', { class: 'er-inner' },
      h('span', { class: 'er-kicker' }, text.resultsKicker),
      h('span', { class: 'er-title' }, text.resultsTitle),
      ...vals.map((v, i) => h('div', { class: 'er-row', style: `animation-delay:${0.25 + i * 0.35}s` }, h('span', { class: 'er-key' }, v.label), v.el)),
      h('div', { class: 'er-row er-rating', style: `animation-delay:${0.25 + rows.length * 0.35}s` }, h('span', { class: 'er-key' }, text.rating), h('span', { class: 'er-chip', style: totals.rating ? `background:${rating.colors[totals.rating]}` : '' }, totals.rating ? rating.labels[totals.rating] : '—'))));
  const wrap = h('div', { class: 'er-wrap' }, card, stamp, go);
  layer.classList.add('showing-results');
  layer.append(wrap);

  // Count the numbers up one row at a time, then stamp.
  const start = performance.now();
  let raf = 0;
  const tick = () => {
    const s = (performance.now() - start) / 1000;
    rows.forEach(([, target], i) => {
      const k = Math.min(1, Math.max(0, (s - (0.25 + i * 0.35)) / 0.6));
      vals[i]!.el.textContent = String(Math.round(target * k));
    });
    if (s > 0.25 + rows.length * 0.35 + 0.5) stamp.classList.add('on');
    if (s < 4) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  go.addEventListener('click', onContinue);
  const key = (e: KeyboardEvent) => {
    if (e.repeat || (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'Escape')) return;
    e.preventDefault();
    onContinue();
  };
  window.addEventListener('keydown', key);
  go.focus({ preventScroll: true });
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', key);
    wrap.remove();
  };
}
