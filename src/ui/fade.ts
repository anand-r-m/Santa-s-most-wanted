/**
 * One black fade overlay shared by every scene (the chimney trip fades out in the exterior and back in
 * inside the interior). Sits above the canvas and touch controls, below the HUD.
 */
import type { UIRoot } from './root';

const layers = new WeakMap<UIRoot, HTMLDivElement>();

export function setFade(ui: UIRoot, alpha: number): void {
  let el = layers.get(ui);
  if (!el) {
    if (alpha <= 0) return;
    el = ui.layer('fade-layer');
    layers.set(ui, el);
  }
  const a = Math.min(1, Math.max(0, alpha));
  el.style.opacity = String(a);
  el.style.visibility = a > 0 ? 'visible' : 'hidden';
}
