/** Pause state. Several reasons can hold the game paused at once ('menu', 'orientation'). */
export class Pause {
  private reasons = new Set<string>();
  private fns = new Set<(paused: boolean) => void>();
  private reasonFns = new Set<() => void>();

  get paused(): boolean {
    return this.reasons.size > 0;
  }

  has(reason: string): boolean {
    return this.reasons.has(reason);
  }

  set(reason: string, on: boolean): void {
    if (this.reasons.has(reason) === on) return;
    const before = this.paused;
    if (on) this.reasons.add(reason);
    else this.reasons.delete(reason);
    if (before !== this.paused) for (const f of [...this.fns]) f(this.paused);
    for (const f of [...this.reasonFns]) f();
  }

  /** Every reason held right now (debug, crash log). */
  list(): string[] {
    return [...this.reasons];
  }

  toggle(reason: string): void {
    this.set(reason, !this.reasons.has(reason));
  }

  onChange(f: (paused: boolean) => void): () => void {
    this.fns.add(f);
    return () => this.fns.delete(f);
  }

  /** Any reason was added or removed, also when the game was already paused (rotating the phone under the arrest screen). */
  onReasons(f: () => void): () => void {
    this.reasonFns.add(f);
    return () => this.reasonFns.delete(f);
  }
}
