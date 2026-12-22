import type { EventBus } from '../core/events';
import { DawnTimer } from './dawnTimer';
import { DeliveryState, nearestInteractable, type TargetHouse } from './deliveryState';

export type RegionStatus = 'playing' | 'failed' | 'complete';

export interface DeliveryRules {
  range: number;
  dawnSeconds: number;
  prompt: { label: string; key: string };
  /** Houses whose chimney has a riddle lock: E opens the lock (`lock:open`); the delivery starts once it is solved. */
  locked?: string[];
}

/**
 * The exterior delivery loop, free of rendering: interact prompt, delivery:start → delivery:complete,
 * dawn countdown, region complete / failed. Talks only through the bus.
 */
export class DeliverySystem {
  readonly state: DeliveryState;
  readonly dawn: DawnTimer;
  status: RegionStatus = 'playing';
  private current: TargetHouse | null = null;
  private locks: Set<string>;
  /** The house whose lock is open right now. */
  private opening: string | null = null;
  private lastSecond = -1;
  /** Another scene is on top: E belongs to it, only the dawn clock runs here. */
  private suspended = false;
  private offs: (() => void)[] = [];

  constructor(private bus: EventBus, targets: TargetHouse[], private rules: DeliveryRules) {
    this.state = new DeliveryState(targets);
    this.dawn = new DawnTimer(rules.dawnSeconds);
    this.locks = new Set(rules.locked ?? []);
    this.offs.push(
      bus.on('lock:solved', ({ houseId }) => this.onSolved(houseId)),
      bus.on('lock:cancel', () => (this.opening = null)),
      bus.on('input:interact', () => this.interact()),
      bus.on('delivery:complete', ({ houseId }) => this.onComplete(houseId)),
    );
    this.tick();
  }

  get target(): TargetHouse | null {
    return this.current;
  }

  /** True while Santa must stand still (delivery animation running or the region has ended). */
  get locked(): boolean {
    return this.status !== 'playing' || this.state.busy || this.opening !== null;
  }

  isLocked(houseId: string): boolean {
    return this.locks.has(houseId);
  }

  get lockedCount(): number {
    return this.locks.size;
  }

  update(dt: number, px: number, pz: number): void {
    if (this.status !== 'playing') return;
    this.dawn.update(dt);
    this.tick();
    if (this.dawn.expired) {
      this.finish('failed');
      this.bus.emit('dawn:reached', {});
      this.bus.emit('region:failed', { reason: 'dawn' });
      return;
    }
    const next = this.suspended || this.state.busy || this.opening ? null : nearestInteractable(this.state, px, pz, this.rules.range);
    if (next?.id !== this.current?.id) {
      this.current = next;
      this.bus.emit('interact:prompt', next ? { ...this.rules.prompt } : null);
    }
  }

  setSuspended(on: boolean): void {
    this.suspended = on;
    if (on) this.setPromptOff();
  }

  /** Start delivering to the house in range (keyboard E / touch USE). */
  interact(): void {
    if (this.suspended || this.status !== 'playing' || !this.current) return;
    const id = this.current.id;
    if (this.opening) return;
    if (this.locks.has(id)) {
      this.opening = id;
      this.setPromptOff();
      this.bus.emit('lock:open', { houseId: id });
      return;
    }
    this.startDelivery(id);
  }

  private onSolved(houseId: string): void {
    if (this.opening !== houseId) return;
    this.opening = null;
    this.locks.delete(houseId);
    if (this.status === 'playing') this.startDelivery(houseId);
  }

  private startDelivery(id: string): void {
    if (!this.state.start(id)) return;
    this.setPromptOff();
    this.bus.emit('delivery:start', { houseId: id });
  }

  dispose(): void {
    for (const o of this.offs) o();
    this.offs = [];
    this.setPromptOff();
  }

  private onComplete(houseId: string): void {
    if (this.status !== 'playing' || !this.state.complete(houseId)) return;
    this.bus.emit('delivery:done', { houseId, giftsLeft: this.state.remaining, total: this.state.total });
    if (this.state.allDelivered) {
      this.finish('complete');
      this.bus.emit('region:complete', { secondsLeft: this.dawn.secondsLeft, delivered: this.state.delivered, total: this.state.total });
    }
  }

  private finish(s: RegionStatus): void {
    this.status = s;
    this.setPromptOff();
  }

  private setPromptOff(): void {
    if (this.current) {
      this.current = null;
      this.bus.emit('interact:prompt', null);
    }
  }

  /** dawn:tick once per displayed second. */
  private tick(): void {
    const s = Math.ceil(this.dawn.secondsLeft);
    if (s !== this.lastSecond) {
      this.lastSecond = s;
      this.bus.emit('dawn:tick', { secondsLeft: s });
    }
  }
}
