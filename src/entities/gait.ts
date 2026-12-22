/**
 * How Santa moves inside a house: tiptoe by default (silent), walk on demand (louder), never run.
 * Keyboard: C / Ctrl toggles. Touch: a light push tiptoes, a full push walks (with hysteresis so it doesn't flicker).
 */
import type { Input } from '../core/input/input';

export interface GaitSpeeds {
  /** Top speeds as fractions of run speed. */
  tiptoeFraction: number;
  walkFraction: number;
  /** Stick deflection (0..1) that starts walking, and how far it must fall back before tiptoeing again. */
  walkPush: number;
  walkPushHysteresis: number;
}

export class IndoorGait {
  walking = false;
  private toggled = false;
  private pushed = false;

  constructor(private cfg: GaitSpeeds) {}

  /** Reads this frame's input. Returns the factor to apply to the move direction (whose length is the stick push, or 1 on keys). */
  update(input: Input): number {
    const c = this.cfg;
    if (input.pressed('tiptoe')) this.toggled = !this.toggled;
    const push = input.stick();
    this.pushed = push > 0 && push >= (this.pushed ? c.walkPush - c.walkPushHysteresis : c.walkPush);
    this.walking = push > 0 ? this.pushed : this.toggled;
    if (push === 0) return this.walking ? c.walkFraction : c.tiptoeFraction;
    const speed = this.walking ? c.walkFraction : c.tiptoeFraction * Math.min(1, push / c.walkPush);
    const a = input.axis();
    const len = Math.hypot(a.x, a.y);
    return len > 0 ? speed / len : 0;
  }
}
