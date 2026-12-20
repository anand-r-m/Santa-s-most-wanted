/**
 * Chimney riddle lock (pure logic + bus). `lock:open` → a riddle with an answer timer; a right answer
 * emits `lock:solved` (the delivery then goes on as normal); a wrong answer or a timeout is a CLANG:
 * a `noise:emitted` at the chimney (nearby watchers hear it), `wanted:add`, `lock:wrong`, then a new riddle.
 * The scene freezes the world while `active`; only the dawn clock keeps running.
 */
import type { EventBus } from '../core/events';
import { RiddleDeck, shuffleAnswers, type Riddle, type RiddleAnswer, type RiddleConfig } from './riddles';

export interface RiddleView {
  riddle: Riddle;
  /** In on-screen order. */
  answers: RiddleAnswer[];
  /** 1-based number of the lock being opened, and how many locks the region has. */
  n: number;
  total: number;
}

export type AnswerResult = 'correct' | 'wrong';

export class RiddleLock {
  houseId: string | null = null;
  view: RiddleView | null = null;
  timeLeft = 0;
  /** Counts down after a wrong answer (the UI flashes; input is ignored). */
  flash = 0;
  /** Locks solved so far in this region. */
  solved = 0;
  /** The riddle ids shown so far (tests, debug). */
  readonly shown: string[] = [];
  private offs: (() => void)[];

  constructor(
    private bus: EventBus,
    private cfg: RiddleConfig,
    private deck: RiddleDeck,
    private rng: () => number,
    readonly total: number,
    private locate: (houseId: string) => { x: number; z: number },
  ) {
    this.offs = [bus.on('lock:open', ({ houseId }) => this.open(houseId))];
  }

  get active(): boolean {
    return this.houseId !== null;
  }

  /** Open the lock of a house. `riddleId` forces a riddle (debug). */
  open(houseId: string, riddleId?: string): void {
    if (this.active) return;
    this.houseId = houseId;
    this.nextRiddle(riddleId);
  }

  private nextRiddle(forceId?: string): void {
    const r = (forceId ? this.deck.byId(forceId) : undefined) ?? this.deck.next();
    this.view = { riddle: r, answers: shuffleAnswers(r, this.rng), n: Math.min(this.total, this.solved + 1), total: this.total };
    this.timeLeft = this.cfg.seconds;
    this.flash = 0;
    this.shown.push(r.id);
    this.bus.emit('lock:riddle', { houseId: this.houseId!, riddleId: r.id, n: this.view.n, total: this.total });
  }

  /** Pick an answer by its on-screen index. Null when nothing is open / the lock is jammed. */
  answer(index: number): AnswerResult | null {
    const v = this.view;
    if (!v || !this.active || this.flash > 0) return null;
    const a = v.answers[index];
    if (!a) return null;
    if (a.correct) {
      this.solve();
      return 'correct';
    }
    this.clang('wrong');
    return 'wrong';
  }

  /** Back off the roof: no penalty. */
  cancel(): void {
    if (!this.active) return;
    const id = this.houseId!;
    this.close();
    this.bus.emit('lock:cancel', { houseId: id });
  }

  update(dt: number): void {
    if (!this.active) return;
    if (this.flash > 0) {
      this.flash -= dt;
      if (this.flash <= 0) this.nextRiddle();
      return;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) this.clang('timeout');
  }

  private solve(): void {
    const id = this.houseId!;
    this.solved++;
    this.close();
    this.bus.emit('audio:play', { id: 'lock_click' });
    this.bus.emit('lock:solved', { houseId: id });
  }

  private clang(reason: 'wrong' | 'timeout'): void {
    const id = this.houseId!;
    const at = this.locate(id);
    this.timeLeft = 0;
    this.bus.emit('audio:play', { id: 'lock_clang' });
    this.bus.emit('noise:emitted', { x: at.x, z: at.z, radius: this.cfg.clang.radius, source: this.cfg.clang.source });
    this.bus.emit('wanted:add', { amount: this.cfg.wanted, source: 'riddle' });
    this.bus.emit('lock:wrong', { houseId: id, reason });
    if (this.cfg.wrongFlashSeconds > 0) this.flash = this.cfg.wrongFlashSeconds;
    else this.nextRiddle();
  }

  private close(): void {
    this.houseId = null;
    this.view = null;
    this.flash = 0;
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs = [];
  }
}
