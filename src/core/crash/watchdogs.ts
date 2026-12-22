/**
 * Silent-failure watchdogs: the game "runs" (no exception) but the player sees nothing or can do nothing. Pure: install.ts feeds one
 * snapshot per sample, each rule must hold for its number of seconds before it reports.
 */
import type { FlowStateName } from '../gameFlow';

export interface Snapshot {
  flow: FlowStateName;
  /** Scene stack ids, bottom to top. */
  scenes: readonly string[];
  switching: boolean;
  /** Bumps on every flow or scene change. */
  change: number;
  paused: readonly string[];
  /** Pause reasons whose screen is really in the DOM. */
  shown: readonly string[];
  /** Santa's cookies as last announced. */
  hp: number;
  /** Seconds to dawn as last announced (null: none yet). */
  dawn: number | null;
  /** The top scene accepts input (null: a menu / cutscene, never soft-locked). */
  controllable: boolean | null;
  /** Triangles of the last scene render, null for DOM-only scenes. */
  triangles: number | null;
  /** The canvas is one flat colour. Null = not measured. */
  flat: boolean | null;
  /** Class of an opaque, empty element that hides the whole screen. */
  cover: string | null;
}

export interface WatchdogConfig {
  blankSeconds: number;
  coverSeconds: number;
  mismatchSeconds: number;
  arrestSeconds: number;
  duelOverSeconds: number;
  softLockSeconds: number;
  loadSeconds: number;
}

/** Which scenes may be on top in each flow state. */
const TOP: Record<FlowStateName, readonly string[]> = {
  home: ['home'], intro: ['intro'], region: ['exterior', 'interior', 'duel'], summary: ['summary'], draft: ['draft'], ending: ['ending'], credits: ['credits'],
};

export class Watchdogs {
  private held = new Map<string, number>();
  private lastDawn: number | null = null;
  private lastChange = -1;

  constructor(private cfg: WatchdogConfig) {}

  reset(): void {
    this.held.clear();
  }

  /** `dt` = real seconds since the last sample. Returns the rules that failed now (each once until it clears). */
  step(dt: number, s: Snapshot): { code: string; message: string }[] {
    const c = this.cfg, out: { code: string; message: string }[] = [];
    if (s.change !== this.lastChange) {
      this.lastChange = s.change;
      this.held.clear();
      this.lastDawn = s.dawn;
    }
    const rule = (code: string, bad: boolean, seconds: number, message: string) => {
      const before = this.held.get(code) ?? 0;
      if (!bad) return void this.held.delete(code);
      const t = before + dt;
      this.held.set(code, t);
      if (t >= seconds && before < seconds) out.push({ code, message });
    };
    const top = s.scenes[s.scenes.length - 1];
    rule('load-stuck', s.switching, c.loadSeconds, `a scene has been loading for ${c.loadSeconds} s`);
    if (s.switching || top === 'gallery') return out;
    const paused = s.paused.length > 0;

    rule('blank-render', s.triangles === 0, c.blankSeconds, `"${top}" renders 0 triangles`);
    rule('blank-canvas', s.flat === true && !s.paused.includes('context'), c.blankSeconds, `the canvas is one flat colour in "${top}"`);
    rule('blank-cover', s.cover !== null && !s.paused.includes('menu') && !s.paused.includes('orientation'), c.coverSeconds, `"${s.cover}" covers the whole screen`);
    rule('flow-mismatch', !top || !TOP[s.flow].includes(top), c.mismatchSeconds, `flow "${s.flow}" but the top scene is "${top ?? 'none'}"`);
    rule('no-arrest', s.hp <= 0 && top === 'exterior' && !s.paused.includes('arrest'), c.arrestSeconds, '0 cookies in the exterior but no arrest');
    rule('duel-over', s.hp <= 0 && top === 'duel' && !paused, c.duelOverSeconds, '0 cookies but the duel never ended');
    for (const r of ['arrest', 'card', 'menu']) rule(`stuck-pause-${r}`, s.paused.includes(r) && !s.shown.includes(r), c.mismatchSeconds, `paused by "${r}" but its screen is not there`);
    const ticking = this.lastDawn !== null && s.dawn !== null && s.dawn < this.lastDawn && (paused || s.flow !== 'region');
    this.lastDawn = s.dawn;
    // One tick may land in the same sample as the pause.
    rule('dawn-while-paused', ticking, dt * 2, `the dawn timer runs while ${paused ? 'paused' : `in "${s.flow}"`}`);
    if (!paused) rule('soft-lock', s.controllable === false, c.softLockSeconds, `no control in "${top}" for ${c.softLockSeconds} s`);
    return out;
  }
}
