/** Ability cooldowns by id. */
export class Cooldowns {
  private left = new Map<string, number>();
  private total = new Map<string, number>();

  ready(id: string): boolean {
    return (this.left.get(id) ?? 0) <= 0;
  }
  start(id: string, seconds: number): void {
    this.left.set(id, seconds);
    this.total.set(id, seconds);
  }
  remaining(id: string): number {
    return Math.max(0, this.left.get(id) ?? 0);
  }
  /** 1 = just used, 0 = ready. */
  fraction(id: string): number {
    const t = this.total.get(id) ?? 0;
    return t > 0 ? this.remaining(id) / t : 0;
  }
  update(dt: number): void {
    for (const [k, v] of this.left) if (v > 0) this.left.set(k, Math.max(0, v - dt));
  }
  refill(): void {
    for (const k of this.left.keys()) this.left.set(k, 0);
  }
}
