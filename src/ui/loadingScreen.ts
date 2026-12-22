/** Boot loading screen: the logo, a candy-cane progress bar and rotating tips. Progress is driven by `track()` wrapping the GLB loader. */
import { h } from './root';
import { buildLogo } from './logo';
import tipsJson from '../data/loadingTips.json';

export function parseTips(raw: unknown): string[] {
  const tips = (raw as { tips?: unknown } | null)?.tips;
  if (!Array.isArray(tips) || tips.length === 0 || !tips.every((t) => typeof t === 'string' && t.length > 0)) throw new Error('loadingTips.json: "tips" must be a non-empty array of strings');
  return tips as string[];
}

export class LoadingScreen {
  readonly el: HTMLElement;
  private fill: HTMLElement;
  private pct: HTMLElement;
  private tipEl: HTMLElement;
  private tips = parseTips(tipsJson);
  private started = 0;
  private finished = 0;
  private shown = 0;
  private raf = 0;
  private timer = 0;
  private done = false;

  constructor(title1: string, title2: string, status: string) {
    this.fill = h('div', { class: 'ld-fill' });
    this.pct = h('span', { class: 'ld-pct' }, '0%');
    this.tipEl = h('p', { class: 'ld-tip' }, this.tips[Math.floor(Math.random() * this.tips.length)]!);
    this.el = h('div', { class: 'loading' },
      buildLogo(title1, title2),
      h('div', { class: 'ld-bar', role: 'progressbar', 'aria-label': status }, this.fill),
      h('div', { class: 'ld-row' }, h('span', { class: 'ld-status' }, status), this.pct),
      this.tipEl);
    document.body.appendChild(this.el);
    let i = this.tips.indexOf(this.tipEl.textContent ?? '');
    this.timer = window.setInterval(() => {
      i = (i + 1) % this.tips.length;
      this.tipEl.classList.add('out');
      window.setTimeout(() => { this.tipEl.textContent = this.tips[i]!; this.tipEl.classList.remove('out'); }, 220);
    }, 3200);
    const tick = (): void => {
      // Real progress (finished / started requests) eased on screen; never goes backwards, never claims 100% until done.
      const target = this.done ? 1 : Math.min(0.95, this.started === 0 ? 0.04 : this.finished / this.started * 0.9 + 0.05);
      this.shown += (Math.max(this.shown, target) - this.shown) * 0.12;
      this.fill.style.width = `${(this.shown * 100).toFixed(1)}%`;
      this.pct.textContent = `${Math.round(this.shown * 100)}%`;
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /** Wrap an async loader so every request counts toward the bar. */
  track<A extends unknown[], T>(fn: (...a: A) => Promise<T>): (...a: A) => Promise<T> {
    return async (...a: A) => {
      this.started++;
      try { return await fn(...a); } finally { this.finished++; }
    };
  }

  /** Fill the bar, then fade out and remove. */
  async finish(): Promise<void> {
    this.done = true;
    await new Promise((r) => window.setTimeout(r, 350));
    this.el.classList.add('leaving');
    await new Promise((r) => window.setTimeout(r, 400));
    this.dispose();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    clearInterval(this.timer);
    this.el.remove();
  }
}
