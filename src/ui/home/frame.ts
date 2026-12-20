import { h } from '../root';

const CORNER = `<svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true">
<path d="M6 6 H70" stroke="#F2C94C" stroke-width="3" stroke-linecap="round" opacity=".8"/><path d="M6 6 V70" stroke="#F2C94C" stroke-width="3" stroke-linecap="round" opacity=".8"/>
<path d="M14 14 H44 M14 14 V44" stroke="#F2C94C" stroke-width="1.5" stroke-linecap="round" opacity=".5"/>
<g><path d="M20 28 Q30 12 46 16 Q40 30 20 28Z" fill="#3F9C5A"/><path d="M28 36 Q46 30 52 44 Q38 52 28 36Z" fill="#1F5E43"/><path d="M26 22 Q34 36 24 50 Q12 36 26 22Z" fill="#2B7A56"/>
<circle cx="30" cy="34" r="5" fill="#D6342E"/><circle cx="38" cy="30" r="4.2" fill="#E8574F"/><circle cx="33" cy="41" r="4" fill="#A8282A"/></g>
<path d="M62 12 q22 0 22 20" fill="none" stroke="#F7F3EA" stroke-width="7" stroke-linecap="round"/><path d="M62 12 q22 0 22 20" fill="none" stroke="#D6342E" stroke-width="7" stroke-dasharray="5 7" stroke-linecap="round"/>
</svg>`;

/** A thin gold frame with holly + candy-cane corners. Pure decoration: pointer-events none, sits under every button. */
export function mountFrame(parent: HTMLElement): HTMLElement {
  const f = h('div', { class: 'home-frame' });
  for (const c of ['tl', 'tr', 'bl', 'br']) {
    const k = h('div', { class: `frame-corner ${c}` });
    k.innerHTML = CORNER;
    f.append(k);
  }
  parent.append(f);
  return f;
}
