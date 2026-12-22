/**
 * Region-1 tutorial chips (data/tutorial.json). Pure state machine: scopes, timers, a one-at-a-time queue and the saved flags.
 * The chip UI (ui/hintChip.ts) only renders `onShow`; nothing here ever touches input.
 */
import { V, type Json } from '../data/validate';
import type { TutorialSave } from '../core/save';

export type Scope = 'exterior' | 'interior' | 'duel';
export const TRIGGERS = ['toy', 'riddle', 'telegraph', 'giftPlaced', 'enemyNear'] as const;
export type Trigger = (typeof TRIGGERS)[number];

export interface TutorialHint {
  id: string;
  scope: Scope;
  after?: number;
  on?: Trigger;
  text: string;
  touch: string;
  seconds: number;
}

export interface TutorialConfig {
  region: string;
  chipSeconds: number;
  gapSeconds: number;
  enemyNearTiles: number;
  skipLabel: string;
  hints: TutorialHint[];
}

export function parseTutorial(raw: Json, file = 'tutorial.json'): TutorialConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const chipSeconds = v.num(o.chipSeconds, 'chipSeconds', 1);
  const ids = new Set<string>();
  const hints = v.arr(o.hints, 'hints').map((hr, i): TutorialHint => {
    const p = `hints[${i}]`;
    const h = v.obj(hr, p);
    const id = v.str(h.id, `${p}.id`);
    if (ids.has(id)) v.fail(`${p}.id`, `duplicate hint "${id}"`);
    ids.add(id);
    const scope = v.str(h.scope, `${p}.scope`);
    if (scope !== 'exterior' && scope !== 'interior' && scope !== 'duel') v.fail(`${p}.scope`, 'must be exterior / interior / duel');
    const on = h.on === undefined ? undefined : v.str(h.on, `${p}.on`);
    if (on !== undefined && !(TRIGGERS as readonly string[]).includes(on)) v.fail(`${p}.on`, `must be one of ${TRIGGERS.join(', ')}`);
    if (on === undefined && h.after === undefined) v.fail(p, 'needs `after` or `on`');
    const text = v.str(h.text, `${p}.text`);
    return { id, scope: scope as Scope, on: on as Trigger | undefined, after: h.after === undefined ? undefined : v.num(h.after, `${p}.after`, 0), text, touch: v.optStr(h.touch, `${p}.touch`) ?? text, seconds: v.optNum(h.seconds, `${p}.seconds`, chipSeconds, 1) };
  });
  return { region: v.str(o.region, 'region'), chipSeconds, gapSeconds: v.num(o.gapSeconds, 'gapSeconds', 0), enemyNearTiles: v.num(o.enemyNearTiles, 'enemyNearTiles', 1), skipLabel: v.str(o.skipLabel, 'skipLabel'), hints };
}

export class Tutorial {
  private scope: Scope | null = null;
  private region = false;
  private scopeTime = 0;
  private queue: TutorialHint[] = [];
  private current: { hint: TutorialHint; left: number } | null = null;
  private gap = 0;
  /** Called with the chip text (or null when it goes away). */
  onShow: (text: string | null) => void = () => {};

  /** `enabled` = the "Show tutorial hints" setting; `onSkip` lets the "Skip tips" button switch that setting off. */
  constructor(
    readonly cfg: TutorialConfig, private save: TutorialSave, private persist: () => void, private touch: () => boolean,
    private enabled: () => boolean = () => true, private onSkip: () => void = () => {},
  ) {}

  /** Tips are on for the first run of the tutorial region unless switched off, skipped or finished. */
  get active(): boolean {
    return this.region && this.enabled() && !this.save.skipped && !this.save.done;
  }

  /** The settings toggle went back ON: the Region 1 tips come again. */
  reenable(): void {
    this.save.skipped = false;
    this.save.done = false;
    this.save.seen.length = 0;
    this.persist();
  }

  /** True while the hint hasn't been shown yet (so scenes can skip their own duplicate toast). */
  wants(id: string): boolean {
    return this.active && !this.save.seen.includes(id);
  }

  begin(regionId: string): void {
    this.region = regionId === this.cfg.region;
    this.scope = this.region ? 'exterior' : null;
    this.scopeTime = 0;
    this.clear();
  }

  end(): void {
    this.region = false;
    this.scope = null;
    this.clear();
  }

  /** The first run is over (region delivered). */
  finish(): void {
    if (!this.region || this.save.done) return;
    this.save.done = true;
    this.persist();
    this.clear();
  }

  setScope(s: Scope): void {
    if (!this.region) return;
    if (s !== this.scope) this.clear(); // a chip never carries over into a duel / interior (BUGS.md B03)
    this.scope = s;
    this.scopeTime = 0;
  }

  skip(): void {
    this.save.skipped = true;
    this.persist();
    this.clear();
    this.onSkip();
  }

  fire(t: Trigger): void {
    if (!this.active || !this.scope) return;
    for (const h of this.cfg.hints) if (h.on === t && h.scope === this.scope) this.enqueue(h);
  }

  update(dt: number): void {
    if (!this.active) return;
    if (this.scope) {
      this.scopeTime += dt;
      for (const h of this.cfg.hints) if (h.scope === this.scope && h.after !== undefined && this.scopeTime >= h.after) this.enqueue(h);
    }
    if (this.current) {
      this.current.left -= dt;
      if (this.current.left <= 0) {
        this.current = null;
        this.gap = this.cfg.gapSeconds;
        this.onShow(null);
      }
    } else if (this.queue.length > 0) {
      this.gap -= dt;
      if (this.gap > 0) return;
      if (this.waitingForOpener()) return;
      const h = this.queue.shift()!;
      // A hint that belongs to a scope we already left is dropped.
      if (h.scope !== this.scope) return;
      this.current = { hint: h, left: h.seconds };
      // Marked seen only once it is really on screen (a dropped hint can come back; BUGS.md B04).
      this.save.seen.push(h.id);
      this.persist();
      this.onShow(this.touch() ? h.touch : h.text);
    }
  }

  /** Queue a hint once; it is marked seen when it shows, so it can never repeat. Timed hints go before triggered ones. */
  private enqueue(h: TutorialHint): void {
    if (this.save.seen.includes(h.id) || this.current?.hint.id === h.id || this.queue.some((q) => q.id === h.id)) return;
    const i = h.after === undefined ? -1 : this.queue.findIndex((q) => q.after === undefined);
    if (i < 0) this.queue.push(h);
    else this.queue.splice(i, 0, h);
  }

  /** The scope's first timed hint (e.g. "move") hasn't shown yet and isn't due: hold triggered chips until it is (BUGS.md B17). */
  private waitingForOpener(): boolean {
    let opener: TutorialHint | null = null;
    for (const h of this.cfg.hints) if (h.scope === this.scope && h.after !== undefined && (!opener || h.after < opener.after!)) opener = h;
    return !!opener && !this.save.seen.includes(opener.id) && this.scopeTime < opener.after!;
  }

  private clear(): void {
    this.queue = [];
    this.current = null;
    this.gap = 0;
    this.onShow(null);
  }
}
