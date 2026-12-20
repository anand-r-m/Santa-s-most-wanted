/** Pause state. Several reasons can hold the game paused at once ('menu', 'orientation'). */
export class Pause {
  private reasons = new Set<string>();
  private fns = new Set<(paused: boolean) => void>();

  get paused(): boolean {
    return this.reasons.size > 0;
  }

  has(reason: string): boolean {
    return this.reasons.has(reason);
  }

  set(reason: string, on: boolean): void {
    const before = this.paused;
    if (on) this.reasons.add(reason);
    else this.reasons.delete(reason);
    if (before !== this.paused) for (const f of this.fns) f(this.paused);
  }

  toggle(reason: string): void {
    this.set(reason, !this.reasons.has(reason));
  }

  onChange(f: (paused: boolean) => void): () => void {
    this.fns.add(f);
    return () => this.fns.delete(f);
  }
}
