/** Voice pool: caps simultaneous sounds (default 24), per-id and retrigger limits. Time-based, so it needs no callbacks. */

export interface VoiceEntry { id: string; end: number; pri: number; start: number; stop: (() => void) | null }
export interface VoiceLimits { max: number; perIdMax: number; minGapMs: number }

export class VoicePool {
  private live: VoiceEntry[] = [];
  private lastStart = new Map<string, number>();

  constructor(private limits: VoiceLimits) {}

  get count(): number { return this.live.length; }

  private prune(now: number): void {
    this.live = this.live.filter((v) => v.end > now);
  }

  /** Try to start a voice at `now` (seconds). Returns the entry, or null if rejected (too many / too quick / outranked). */
  acquire(id: string, pri: number, duration: number, now: number, stop: (() => void) | null = null): VoiceEntry | null {
    this.prune(now);
    const last = this.lastStart.get(id);
    if (last !== undefined && (now - last) * 1000 < this.limits.minGapMs) return null;
    const same = this.live.filter((v) => v.id === id);
    if (same.length >= this.limits.perIdMax) {
      // Steal the oldest of the same id.
      this.release(same[0]!);
    }
    if (this.live.length >= this.limits.max) {
      // Steal the lowest-priority, oldest voice, but never one that outranks us.
      let victim: VoiceEntry | null = null;
      for (const v of this.live) if (!victim || v.pri < victim.pri || (v.pri === victim.pri && v.start < victim.start)) victim = v;
      if (!victim || victim.pri > pri) return null;
      this.release(victim);
    }
    const e: VoiceEntry = { id, end: now + duration, pri, start: now, stop };
    this.live.push(e);
    this.lastStart.set(id, now);
    return e;
  }

  release(e: VoiceEntry): void {
    const i = this.live.indexOf(e);
    if (i >= 0) this.live.splice(i, 1);
    e.stop?.();
  }

  /** Scene change: cut every voice with priority <= maxPri (default all). */
  stopAll(): void {
    const all = this.live;
    this.live = [];
    for (const v of all) v.stop?.();
    this.lastStart.clear();
  }
}
