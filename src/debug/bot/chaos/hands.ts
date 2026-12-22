/**
 * The bot's hands: real keys, touch PointerEvents and clicks on whatever is visibly clickable, never blocking a frame (held buttons and
 * delayed second taps are released by `tick`).
 */
import type { Action } from '../../../core/input/input';
import type { Driver } from '../driver';
import { blocked, keyFor, newPointerId, pointer } from '../input';
import type { Journal, Rand } from './log';

/** How much a player wants each button (first match wins). 0 = never. */
const WEIGHTS: readonly (readonly [string, number])[] = [
  // Not game logic, or they need a real user gesture / end the run.
  ['.fs-btn, .crash-screen button, .context-lost button, .tc-btn', 0],
  ['.ios-tip-ok', 8],
  ['.house-card-ok', 3],
  ['.diff-card', 0.8],
  ['.diff-start', 4],
  ['.set-reset', 0.15],
  ['.pause-ui .pause-panel .btn-primary', 6],
  ['.pause-ui .pause-settings', 1],
  ['.pause-ui .pause-panel .btn-kraft', 0.7],
  ['.kraft-close, .howto-close, .lo-close', 3],
  ['.arrest-retry, .region-card button', 4],
  ['.arrest-quit', 1.2],
  ['.hint-chip-skip', 0.2],
  ['.cine-skip', 0.7],
  ['.home-play', 2.5],
  ['.up-card, .sum-next, .er-go, .dlg-choice, .rid-answer', 3],
  ['.rid-back, .gp-later, .gp-letter, .peek-btn', 0.6],
  ['.gp-place, .gp-gift', 2.5],
  ['button, .dlg-box', 1],
];

export class Hands {
  private due: { at: number; fn: () => void }[] = [];
  /** Extra weight factor per selector for the current goal. */
  bias: Record<string, number> = {};

  constructor(private d: Driver, private r: Rand, private log: Journal) {}

  later(ms: number, fn: () => void): void {
    this.due.push({ at: performance.now() + ms, fn });
  }

  tick(): void {
    const now = performance.now();
    const ready = this.due.filter((x) => x.at <= now);
    this.due = this.due.filter((x) => x.at > now);
    for (const x of ready) x.fn();
  }

  /** Let go of everything (scene changes, scheme switches). */
  release(): void {
    for (const x of this.due.splice(0)) x.fn();
    this.d.stop();
  }

  key(code: string, ms = 60): void {
    this.d.keyDown(code);
    this.later(ms, () => this.d.keyUp(code));
  }

  /** An action the way the player would do it now: key, or the touch button (skipped when it isn't on screen). */
  act(action: Action, ms = 60): void {
    this.log.note(action);
    if (!this.d.touch) return this.key(keyFor(action), ms);
    const el = this.d.find(`.tc-btn[data-action="${action}"]`);
    if (!el || blocked(el)) return;
    const id = newPointerId();
    pointer(el, 'pointerdown', true, id);
    this.later(ms, () => el.isConnected && pointer(el, 'pointerup', true, id));
  }

  click(el: HTMLElement): void {
    const id = newPointerId(), touch = this.d.touch;
    pointer(el, 'pointerdown', touch, id);
    pointer(el, 'pointerup', touch, id);
    el.click();
  }

  /** Click a random visible button, sometimes twice. False when there is nothing to click. */
  clickSomething(): boolean {
    const list: (readonly [HTMLElement, number])[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('button, .dlg-box')) {
      let w = WEIGHTS.find(([s]) => el.matches(s))?.[1] ?? 0;
      for (const [s, f] of Object.entries(this.bias)) if (el.matches(s)) w *= f;
      if (w > 0 && !blocked(el)) list.push([el, w]);
    }
    if (!list.length) return false;
    const el = this.r.weighted(list);
    const name = `${el.className.split(' ').join('.')} "${(el.textContent ?? '').trim().slice(0, 24)}"`;
    this.log.note(`click ${name}`);
    if (el.matches('.set-toggle')) this.log.hit('ui:settings toggle');
    if (el.matches('.arrest-retry, .region-card button')) this.log.hit('ui:retry');
    if (el.matches('.arrest-quit')) this.log.hit('ui:quit from arrest');
    this.click(el);
    if (this.r.chance(0.12)) {
      this.log.note('double click');
      if (!blocked(el)) this.click(el);
    } else if (this.r.chance(0.08)) {
      this.later(this.r.range(30, 200), () => {
        if (blocked(el)) return;
        this.log.note('late second click');
        this.click(el);
      });
    }
    return true;
  }

  /** A tap / click on empty screen (skips cinematics, lands on layers). */
  tapAnywhere(): void {
    const x = this.r.range(0.1, 0.9) * innerWidth, y = this.r.range(0.1, 0.9) * innerHeight;
    const el = document.elementFromPoint(x, y);
    if (!el || el.closest('button')) return;
    this.log.note('tap screen');
    const id = newPointerId();
    pointer(el, 'pointerdown', this.d.touch, id, x, y);
    pointer(el, 'pointerup', this.d.touch, id, x, y);
    (el as HTMLElement).click?.();
  }

  /** Touch ⇄ keyboard, the way the game notices it (first event of the other kind). */
  switchScheme(): void {
    this.release();
    this.log.hit('ui:scheme switch');
    if (this.d.touch) {
      this.log.note('switch to keyboard');
      this.key('KeyG');
    } else {
      this.log.note('switch to touch');
      const id = newPointerId();
      pointer(document.body, 'pointerdown', true, id, 2, 2);
      pointer(document.body, 'pointerup', true, id, 2, 2);
    }
  }
}
