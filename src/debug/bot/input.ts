/**
 * Real input only: KeyboardEvents on the document, PointerEvents on the touch joystick / buttons, clicks on visible DOM.
 */
import type { Action } from '../../core/input/input';

const KEYS: Partial<Record<Action, string>> = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', attack: 'KeyJ', dash: 'ShiftLeft', ability1: 'Digit1', ability2: 'Digit2',
  ability3: 'Digit3', interact: 'KeyE', pause: 'Escape', tiptoe: 'KeyC', super: 'KeyQ', peek: 'Tab',
};
const KEY_NAMES: Record<string, string> = { Escape: 'Escape', Enter: 'Enter', Space: ' ', ShiftLeft: 'Shift', Tab: 'Tab', Backspace: 'Backspace' };

/** Synthetic pointer ids start here (see `shimPointerCapture`). */
const BOT_POINTER = 9000;
let nextPointer = BOT_POINTER;
export const newPointerId = (): number => ++nextPointer;

/** setPointerCapture throws for synthetic pointers, which would abort the game's touch handlers: ignore it for bot ids only. */
export function shimPointerCapture(): void {
  const orig = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (this: Element, id: number) {
    if (id < BOT_POINTER) orig.call(this, id);
  };
}

export function keyEvent(type: 'keydown' | 'keyup', code: string): void {
  const key = KEY_NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, '').toLowerCase();
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}

export const keyFor = (a: Action): string => {
  const k = KEYS[a];
  if (!k) throw new Error(`no key for action "${a}"`);
  return k;
};

export function pointer(el: Element, type: string, touch: boolean, id: number, x?: number, y?: number, button = 0): void {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: touch ? 'touch' : 'mouse', isPrimary: true,
    clientX: x ?? r.x + r.width / 2, clientY: y ?? r.y + r.height / 2, button,
  }));
}

/** Why a player could not click this element right now, or null when they can. */
export function blocked(el: HTMLElement): string | null {
  if (!el.isConnected) return 'detached';
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return 'zero size';
  if ((el as HTMLButtonElement).disabled) return 'disabled';
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return `hidden by ${describe(n)}`;
  }
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return `off screen (${Math.round(x)}, ${Math.round(y)})`;
  const hit = document.elementFromPoint(x, y);
  return hit && (hit === el || el.contains(hit)) ? null : `covered by ${hit ? describe(hit) : 'nothing'}`;
}

const describe = (e: Element): string => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`;

/** Holds the movement keys or the floating joystick. Call `set` every frame (the game releases all input on scene changes). */
export class Stick {
  private keys = new Set<string>();
  private joy: { zone: Element; id: number; x: number; y: number } | null = null;

  constructor(private touch: () => boolean, private radius: number) {}

  /** Screen-space vector: x right, y up, each in -1..1. */
  set(ax: number, ay: number): void {
    if (this.touch()) return this.setTouch(ax, ay);
    const want = new Set<string>();
    if (ax > 0.38) want.add('KeyD');
    if (ax < -0.38) want.add('KeyA');
    if (ay > 0.38) want.add('KeyW');
    if (ay < -0.38) want.add('KeyS');
    for (const k of this.keys) if (!want.has(k)) keyEvent('keyup', k);
    for (const k of want) keyEvent('keydown', k);
    this.keys = want;
  }

  private setTouch(ax: number, ay: number): void {
    if (this.joy && !this.joy.zone.isConnected) this.joy = null;
    if (!this.joy) {
      const zone = document.querySelector<HTMLElement>('.tc-zone');
      if (!zone) return;
      const r = zone.getBoundingClientRect();
      const x = r.x + r.width * 0.4, y = r.y + r.height * 0.55;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !zone.contains(hit)) return; // covered by a modal: a thumb couldn't start the stick either
      this.joy = { zone, id: newPointerId(), x, y };
      pointer(zone, 'pointerdown', true, this.joy.id, x, y);
    }
    const j = this.joy;
    pointer(j.zone, 'pointermove', true, j.id, j.x + ax * this.radius, j.y - ay * this.radius);
  }

  release(): void {
    for (const k of this.keys) keyEvent('keyup', k);
    this.keys.clear();
    if (this.joy?.zone.isConnected) pointer(this.joy.zone, 'pointerup', true, this.joy.id);
    this.joy = null;
  }
}
