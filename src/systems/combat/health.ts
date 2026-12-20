/** Santa's cookies. Pure: the combat loop turns results into bus events. */
export class PlayerHealth {
  hp: number;
  /** Debug god mode: damage is ignored. */
  god = false;
  private inv = 0;

  constructor(readonly max: number, private invulnSeconds: number) {
    this.hp = max;
  }

  get invulnerable(): boolean {
    return this.inv > 0;
  }
  get dead(): boolean {
    return this.hp <= 0;
  }

  update(dt: number): void {
    this.inv = Math.max(0, this.inv - dt);
  }

  /** Take damage unless protected (hit i-frames, dash i-frames, god mode, already down). True if it landed. */
  damage(amount: number, dashInvuln = false): boolean {
    if (this.god || this.inv > 0 || dashInvuln || this.hp <= 0 || amount <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.inv = this.invulnSeconds;
    return true;
  }

  /** A cost Santa pays on purpose (duel escape): ignores i-frames, never goes below 1 cookie. */
  pay(amount: number): void {
    this.hp = Math.max(1, this.hp - amount);
  }

  /** Returns the amount actually healed (0 when full). */
  heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.max, this.hp + amount);
    return this.hp - before;
  }

  refill(): void {
    this.hp = this.max;
  }
}
