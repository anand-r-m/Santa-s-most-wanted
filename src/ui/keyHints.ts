import type { UiText } from './uiText';
import { h, type UIRoot } from './root';

/** Desktop key hint bar. Fades out after `seconds` of play (board 19, pin 8). Returns update(dt) + dispose. */
export function mountKeyHints(ui: UIRoot, text: UiText, seconds: number): { update(dt: number): void; setVisible(v: boolean): void; dispose(): void } {
  const layer = ui.layer('key-hints');
  const bar = h('div', { class: 'hint-bar' });
  for (const hint of text.hints) {
    const item = h('div', { class: hint.duelOnly ? 'hint-item duel-only' : 'hint-item' });
    for (const k of hint.keys) item.append(h('span', { class: 'key' }, k));
    item.append(h('span', { class: 'hint-label' }, hint.label));
    bar.append(item);
  }
  layer.append(bar);
  let t = 0;
  let visible = true;
  return {
    update(dt) {
      if (visible) t += dt;
      bar.classList.toggle('fade', t > seconds || !visible);
    },
    setVisible(v) {
      visible = v;
      bar.classList.toggle('fade', !v || t > seconds);
    },
    dispose: () => layer.remove(),
  };
}
