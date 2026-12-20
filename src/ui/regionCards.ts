import type { EventBus } from '../core/events';
import type { Pause } from '../core/pause';
import type { DeliveryConfig } from '../systems/deliveryConfig';
import { formatClock } from '../systems/dawnTimer';
import { h, type UIRoot } from './root';

/**
 * Placeholder end-of-region cards ("Dawn broke" + Retry, "Region complete" + stats). The real summary is M8.
 * Holds the game paused (reason "card") while shown. `onRestart` reloads the level.
 */
export function mountRegionCards(ui: UIRoot, bus: EventBus, pause: Pause, cfg: DeliveryConfig, onRestart: () => void): () => void {
  const t = cfg.text;
  let layer: HTMLElement | null = null;
  const show = (card: HTMLElement) => {
    layer?.remove();
    layer = ui.layer('region-card-layer');
    layer.append(card);
    pause.set('card', true);
  };
  const restart = () => {
    pause.set('card', false);
    onRestart();
  };
  const offs = [
    bus.on('region:failed', () => {
      const btn = h('button', { class: 'btn btn-primary', type: 'button' }, t.fail.retry);
      btn.addEventListener('click', restart);
      show(h('div', { class: 'region-card fail' },
        h('div', { class: 'card-title' }, t.fail.title),
        h('div', { class: 'card-body' }, t.fail.body),
        btn));
    }),
    bus.on('region:complete', ({ secondsLeft, delivered, total }) => {
      const btn = h('button', { class: 'btn btn-primary', type: 'button' }, t.complete.again);
      btn.addEventListener('click', restart);
      const row = (k: string, v: string) => h('div', { class: 'card-row' }, h('span', {}, k), h('span', { class: 'card-val' }, v));
      show(h('div', { class: 'region-card win' },
        h('div', { class: 'card-title' }, t.complete.title),
        row(t.complete.timeLeft, formatClock(secondsLeft)),
        row(t.complete.gifts, `${delivered} / ${total}`),
        btn));
    }),
  ];
  return () => {
    for (const o of offs) o();
    layer?.remove();
    pause.set('card', false);
  };
}
