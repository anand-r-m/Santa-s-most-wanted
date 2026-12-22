/**
 * Input abstraction. Game code reads actions and a move vector, never raw keys.
 * Sources: keyboard (attachKeyboard) and touch (ui/joystick, M2) which call setVirtual / setVirtualAxis.
 */

export type Action =
  | 'attack' | 'dash' | 'ability1' | 'ability2' | 'ability3' | 'super' | 'interact' | 'pause' | 'tiptoe' | 'peek'
  | 'up' | 'down' | 'left' | 'right'
  | 'debugGrid' | 'fullscreen';

export const KEY_BINDINGS: Record<string, Action> = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyJ: 'attack', Space: 'attack',
  ShiftLeft: 'dash', ShiftRight: 'dash',
  Digit1: 'ability1', Digit2: 'ability2', Digit3: 'ability3',
  KeyQ: 'super',
  KeyE: 'interact',
  KeyC: 'tiptoe', ControlLeft: 'tiptoe', ControlRight: 'tiptoe',
  Tab: 'peek',
  Escape: 'pause',
  KeyG: 'debugGrid',
  KeyF: 'fullscreen',
};

export class Input {
  private keysDown = new Set<string>();
  private virtualDown = new Set<Action>();
  private mouseDown = new Set<Action>();
  private pressedThisFrame = new Set<Action>();
  private virtualAxis = { x: 0, y: 0 };
  /** The game is paused: modal shortcuts (riddle, dialogue, letter) below the pause screen must not react. */
  frozen = false;

  keyDown(code: string): boolean {
    const a = KEY_BINDINGS[code];
    if (!a) return false;
    if (!this.keysDown.has(code)) this.pressedThisFrame.add(a);
    this.keysDown.add(code);
    return true;
  }

  keyUp(code: string): void {
    this.keysDown.delete(code);
  }

  /** Touch buttons. */
  setVirtual(a: Action, down: boolean): void {
    if (down && !this.virtualDown.has(a)) this.pressedThisFrame.add(a);
    if (down) this.virtualDown.add(a);
    else this.virtualDown.delete(a);
  }

  /** Mouse buttons (core/input/mouse). */
  setMouse(a: Action, down: boolean): void {
    if (down && !this.mouseDown.has(a)) this.pressedThisFrame.add(a);
    if (down) this.mouseDown.add(a);
    else this.mouseDown.delete(a);
  }

  /** Ctrl is held: Ctrl+W (walking forward) would close the tab. */
  get ctrlHeld(): boolean {
    return this.keysDown.has('ControlLeft') || this.keysDown.has('ControlRight');
  }

  /** How far the touch stick is pushed, 0..1. */
  stick(): number {
    return Math.min(1, Math.hypot(this.virtualAxis.x, this.virtualAxis.y));
  }

  /** Joystick vector, each component in [-1, 1] (y = up on screen). */
  setVirtualAxis(x: number, y: number): void {
    this.virtualAxis.x = x;
    this.virtualAxis.y = y;
  }

  isDown(a: Action): boolean {
    if (this.virtualDown.has(a) || this.mouseDown.has(a)) return true;
    for (const code of this.keysDown) if (KEY_BINDINGS[code] === a) return true;
    return false;
  }

  /** True only on the frame the action went down. */
  pressed(a: Action): boolean {
    return this.pressedThisFrame.has(a);
  }

  /** A UI that handled this press (a dialogue key, say) removes it so the game doesn't also act on it. */
  consume(a?: Action): void {
    if (a) this.pressedThisFrame.delete(a);
    else this.pressedThisFrame.clear();
  }

  /** Screen-space move vector, length ≤ 1. x = right, y = up. */
  axis(): { x: number; y: number } {
    let x = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0) + this.virtualAxis.x;
    let y = (this.isDown('up') ? 1 : 0) - (this.isDown('down') ? 1 : 0) + this.virtualAxis.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /** Call at the end of every frame. */
  endFrame(): void {
    this.pressedThisFrame.clear();
  }

  releaseAll(): void {
    this.keysDown.clear();
    this.virtualDown.clear();
    this.mouseDown.clear();
    this.virtualAxis.x = this.virtualAxis.y = 0;
  }
}

export function attachKeyboard(input: Input, target: Window = window): () => void {
  const down = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (input.keyDown(e.code)) e.preventDefault();
  };
  const up = (e: KeyboardEvent) => input.keyUp(e.code);
  const blur = () => input.releaseAll();
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', blur);
  };
}
