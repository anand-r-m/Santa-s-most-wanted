/**
 * Desktop mouse: left = attack, right = super. Only real mouse pointers on the game canvas (or the empty part of the touch
 * joystick zone) count; a click on a button, menu or card never attacks. The browser context menu is blocked over the game.
 */
import type { Action, Input } from './input';

const BUTTONS: readonly { button: number; bit: number; action: Action }[] = [
  { button: 0, bit: 1, action: 'attack' },
  { button: 2, bit: 2, action: 'super' },
];

/** The canvas, or a full-screen area that is not a control (UI layers let the pointer through to the canvas anyway). */
export function isGameSurface(target: unknown): boolean {
  const el = target as { id?: string; classList?: { contains(c: string): boolean } } | null;
  return el?.id === 'game-canvas' || el?.classList?.contains('tc-zone') === true;
}

export function attachMouse(input: Input, target: EventTarget = window): () => void {
  // A second button pressed while one is held only fires pointermove, so both events are read.
  const change = (ev: Event) => {
    const e = ev as PointerEvent;
    if (e.pointerType !== 'mouse') return;
    for (const b of BUTTONS) {
      if (e.type === 'pointerdown' && e.button === b.button) {
        if (isGameSurface(e.target)) input.setMouse(b.action, true);
      } else if (e.type === 'pointermove' && e.button === b.button) {
        const held = (e.buttons & b.bit) !== 0;
        if (!held || isGameSurface(e.target)) input.setMouse(b.action, held);
      } else if (e.type === 'pointerup' && (e.buttons & b.bit) === 0) input.setMouse(b.action, false);
    }
  };
  const release = () => {
    for (const b of BUTTONS) input.setMouse(b.action, false);
  };
  const menu = (e: Event) => {
    const tag = (e.target as { tagName?: string } | null)?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
  };
  const listeners: [string, (e: Event) => void][] = [
    ['pointerdown', change], ['pointermove', change], ['pointerup', change], ['pointercancel', release], ['blur', release], ['contextmenu', menu],
  ];
  for (const [type, f] of listeners) target.addEventListener(type, f);
  return () => {
    for (const [type, f] of listeners) target.removeEventListener(type, f);
  };
}
