import type { Input } from '../core/input/input';

/** Debug: show which answer is right / which outcome a choice leads to (toggled by a debug button). */
export const answerHints = { on: false, listeners: new Set<() => void>() };
export function setAnswerHints(on: boolean): void {
  answerHints.on = on;
  for (const f of answerHints.listeners) f();
}

/**
 * Keyboard shortcuts for a modal (dialogue, riddle, gift picker). `keys` maps KeyboardEvent.code to a handler.
 * The game's own Input also saw the key (E = interact, 1/2/3 = abilities): it is consumed here so closing a
 * modal with E doesn't also interact with whatever is nearby on the next frame.
 */
export function bindModalKeys(input: Input, keys: Record<string, () => void>): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || input.frozen) return;
    const fn = keys[e.code];
    if (!fn) return;
    e.preventDefault();
    input.consume();
    fn();
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** Digit1 / Numpad1 … → handler for index 0…; letters A–D likewise via `letters`. */
export function numberKeys(count: number, pick: (i: number) => void): Record<string, () => void> {
  const out: Record<string, () => void> = {};
  for (let i = 0; i < count; i++) {
    out[`Digit${i + 1}`] = () => pick(i);
    out[`Numpad${i + 1}`] = () => pick(i);
  }
  return out;
}
