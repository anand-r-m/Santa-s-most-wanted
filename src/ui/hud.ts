import type { EventBus } from '../core/events';
import type { InputMode } from '../core/input/mode';
import type { DeliveryConfig } from '../systems/deliveryConfig';
import { formatClock } from '../systems/dawnTimer';
import { h, type UIRoot } from './root';

const NS = 'http://www.w3.org/2000/svg';
function svg(html: string, size: number): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 40 40');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = html;
  return s;
}
const COOKIE = '<circle cx="20" cy="22" r="16" fill="#A0673A"/><circle cx="20" cy="20" r="15" fill="#C9A06A"/><g fill="#3A2A1A"><rect x="12" y="13" width="5" height="5" rx="1"/><rect x="23" y="11" width="4" height="4" rx="1"/><rect x="24" y="23" width="5" height="5" rx="1"/><rect x="13" y="25" width="4" height="4" rx="1"/></g>';
const STAR = '<polygon points="20,3 25,15 37,16 28,24 31,36 20,29 9,36 12,24 3,16 15,15" stroke-width="3" stroke-linejoin="round"/>';
const GIFT = '<rect x="5" y="15" width="30" height="20" rx="3" fill="#D6342E"/><rect x="3" y="10" width="34" height="7" rx="2" fill="#E8574F"/><rect x="17" y="10" width="6" height="25" fill="#F2C94C"/>';

export interface Hud {
  /** Placeholder slots: M6 fills cookies (also follows player:damaged), M4 fills stars (also follows wanted:changed). */
  setHealth(cookies: number): void;
  setWanted(level: number): void;
  dispose(): void;
}

/** Gameplay HUD per board 19 (CmpHud): health + wanted top-left, dawn bar top-centre, gifts delivered top-right. */
export function mountHud(ui: UIRoot, bus: EventBus, mode: InputMode, cfg: DeliveryConfig, dawnTotal: number, giftsTotal: number): Hud {
  const t = cfg.text;
  const layer = ui.layer('hud');
  const cookies = Array.from({ length: cfg.hud.cookies }, () => h('span', { class: 'cookie' }));
  const stars = Array.from({ length: cfg.hud.stars }, () => h('span', { class: 'star' }));
  const mk = (el: HTMLElement, svgHtml: string, size: number) => (el.append(svg(svgHtml, size)), el);
  cookies.forEach((c) => mk(c, COOKIE, 38));
  stars.forEach((s) => mk(s, STAR, 24));
  const left = h('div', { class: 'hud-left' },
    h('div', { class: 'hud-cookies', 'data-slot': 'health' }, ...cookies),
    h('div', { class: 'hud-pill hud-wanted', 'data-slot': 'wanted' }, h('span', { class: 'hud-lbl amber' }, t.wantedLabel), ...stars));

  const marker = h('div', { class: 'dawn-marker' });
  const bar = h('div', { class: 'dawn-bar' }, marker);
  const clock = h('span', { class: 'dawn-clock' }, formatClock(dawnTotal));
  const center = h('div', { class: 'hud-center' }, bar, h('div', { class: 'dawn-time' }, clock, h('span', { class: 'hud-lbl dawn-lbl' }, ` ${t.dawnLabel}`)));

  const count = h('span', { class: 'gifts-num' }, '0');
  const toast = h('span', { class: 'gifts-toast' }, t.plusOne);
  const giftsIcon = svg(GIFT, 24);
  giftsIcon.classList.add('gifts-icon');
  const gifts = h('div', { class: 'hud-pill hud-gifts' }, giftsIcon, count, h('span', { class: 'gifts-total' }, ` / ${giftsTotal}`),
    h('span', { class: 'hud-lbl gifts-lbl' }, t.giftsLabel), toast);
  const right = h('div', { class: 'hud-right' }, gifts);
  layer.append(left, center, right);

  const syncMode = () => layer.classList.toggle('touch', mode.kind === 'touch');
  syncMode();

  const setHealth = (n: number) => {
    cookies.forEach((c, i) => c.classList.toggle('lost', i >= Math.ceil(n)));
  };
  const setWanted = (n: number) => {
    const col = n >= 5 ? 'red' : n >= 3 ? 'orange' : 'amber';
    stars.forEach((s, i) => {
      s.classList.toggle('on', i < n);
      s.dataset.tone = col;
    });
    left.querySelector('.hud-wanted')?.classList.toggle('flash', n >= 5);
  };
  setHealth(cfg.hud.cookies);
  setWanted(0);

  const offs = [
    mode.onChange(syncMode),
    bus.on('dawn:tick', ({ secondsLeft }) => {
      clock.textContent = formatClock(secondsLeft);
      marker.style.left = `${(1 - secondsLeft / dawnTotal) * 100}%`;
      center.classList.toggle('warn', secondsLeft <= cfg.dawn.warnSeconds);
    }),
    bus.on('delivery:done', ({ giftsLeft, total }) => {
      count.textContent = String(total - giftsLeft);
      for (const el of [count, toast]) {
        el.classList.remove('pop');
        void el.offsetWidth; // restart the CSS animation
        el.classList.add('pop');
      }
    }),
    bus.on('wanted:changed', ({ level }) => setWanted(level)),
    bus.on('player:damaged', ({ hp }) => setHealth(hp)),
  ];
  return {
    setHealth,
    setWanted,
    dispose() {
      for (const o of offs) o();
      layer.remove();
    },
  };
}
