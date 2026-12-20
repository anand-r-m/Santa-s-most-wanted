import type { Input } from '../core/input/input';
import type { InputMode } from '../core/input/mode';
import { h, type UIRoot } from './root';

/** Touch "map" button under the HUD: hold = whole-house view (the Tab key does the same on desktop). */
export function mountPeekButton(ui: UIRoot, input: Input, mode: InputMode, label: string): () => void {
  const layer = ui.layer('peek-layer');
  const btn = h('button', { class: 'peek-btn', type: 'button' }, label);
  layer.append(btn);
  const set = (down: boolean) => {
    input.setVirtual('peek', down);
    btn.classList.toggle('down', down);
  };
  const down = (e: PointerEvent) => {
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    set(true);
  };
  const up = () => set(false);
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  const sync = () => (layer.style.display = mode.kind === 'touch' ? '' : 'none');
  sync();
  const off = mode.onChange(sync);
  return () => {
    off();
    set(false);
    layer.remove();
  };
}
