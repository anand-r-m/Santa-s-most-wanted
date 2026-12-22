/** UI -> audio glue: delegated hover/press sounds for every button, plus tiny helpers for components with no bus handle. */
import type { EventBus } from '../core/events';

let bus: EventBus | null = null;

export function uiSfx(id: string): void {
  bus?.emit('audio:play', { id });
}

export function uiDuck(source: string, on: boolean): void {
  bus?.emit('audio:duck', { source, on });
}

/** Gameplay touch controls make their own sounds (attack, dash...), so they stay silent here. */
const SKIP = '.tc-zone, .tc-btn, .tc-base';
const BUTTON = 'button, .btn, .up-card, [role="button"]';

export function mountUiSounds(b: EventBus): () => void {
  bus = b;
  let hovered: Element | null = null;
  const over = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as Element | null)?.closest(BUTTON) ?? null;
    if (el === hovered) return;
    hovered = el;
    if (el && !el.closest(SKIP) && !(el as HTMLButtonElement).disabled) uiSfx('ui_hover');
  };
  const down = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest(BUTTON);
    if (el && !el.closest(SKIP) && !(el as HTMLButtonElement).disabled) uiSfx('ui_press');
  };
  document.addEventListener('pointerover', over);
  document.addEventListener('pointerdown', down);
  return () => {
    document.removeEventListener('pointerover', over);
    document.removeEventListener('pointerdown', down);
    bus = null;
  };
}
