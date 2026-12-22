/** DOM pieces of the intro that sit on top of the 3D: the "● LIVE" tag, the BREAKING lower third with a scrolling ticker, and the NAUGHTY stamp (board 06). */
import { h } from './root';

export interface IntroOverlay {
  /** Show the news graphics (beat 1 only). */
  news(on: boolean): void;
  /** Show the stamp on the poster beat. */
  stamp(on: boolean): void;
  update(dt: number): void;
  dispose(): void;
}

export function mountIntroOverlay(layer: HTMLElement, text: Record<string, string>, tickerSpeed: number): IntroOverlay {
  const ticker = h('span', { class: 'news-ticker-text' }, text.ticker ?? '');
  const twin = h('span', { class: 'news-ticker-text' }, text.ticker ?? '');
  const track = h('div', { class: 'news-track' }, ticker, twin);
  const news = h('div', { class: 'news' },
    h('div', { class: 'news-live' }, text.live ?? ''),
    h('div', { class: 'news-lower' },
      h('div', { class: 'news-red' }, h('span', { class: 'news-breaking' }, text.breaking ?? ''), h('span', { class: 'news-headline' }, text.headline ?? '')),
      h('div', { class: 'news-net' }, text.network ?? ''),
      h('div', { class: 'news-ticker' }, track)));
  const stamp = h('div', { class: 'intro-stamp' }, text.stamp ?? '');
  news.hidden = true;
  layer.append(news, stamp);
  let x = 0;
  return {
    news: (on) => { news.hidden = !on; },
    stamp: (on) => stamp.classList.toggle('on', on),
    update: (dt) => {
      const w = ticker.offsetWidth;
      if (w <= 0) return;
      x = (x + tickerSpeed * dt) % w;
      track.style.transform = `translateX(${-x}px)`;
    },
    dispose: () => { news.remove(); stamp.remove(); },
  };
}
