import { h } from './root';

const BOW = `<svg viewBox="0 0 48 40" aria-hidden="true"><path d="M24 24 L4 8 Q-2 20 8 30 Z" fill="#F2C94C"/><path d="M24 24 L44 8 Q50 20 40 30 Z" fill="#F2C94C"/>
<path d="M24 24 L9 12 Q6 20 12 27Z M24 24 L39 12 Q42 20 36 27Z" fill="#CFA632"/><path d="M22 26 L12 38 L19 36 L24 30Z M26 26 L36 38 L29 36 L24 30Z" fill="#F2C94C"/>
<circle cx="24" cy="23" r="5.5" fill="#F2C94C" stroke="#CFA632" stroke-width="2"/></svg>`;

/** "SANTA'S / MOST WANTED": gold kicker with a gift bow, red outlined headline with a snow cap. Styles in home.css (.logo). */
export function buildLogo(title1: string, title2: string, sub?: string): HTMLElement {
  const bow = h('i', { class: 'ht-bow' });
  bow.innerHTML = BOW;
  const kicker = h('span', { class: 'ht-1' }, bow, title1);
  const head = h('span', { class: 'ht-2', 'data-text': title2 }, title2, h('i', { class: 'ht-snow' }));
  const logo = h('div', { class: 'home-title' }, kicker, head);
  if (sub !== undefined) logo.append(h('span', { class: 'ht-line' }, h('i', {}), '✦', h('i', {})), h('span', { class: 'ht-sub' }, sub));
  return logo;
}
