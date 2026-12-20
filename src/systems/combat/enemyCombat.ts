/** An enemy's health, stun, slow, knockback and hit flash. Pure state; the Enemy reads it every frame. */
export type HitResult = 'ignored' | 'hurt' | 'defeated';

export class EnemyCombat {
  hp: number;
  /** Shown HP pips only after the first hit. */
  hurt = false;
  stunLeft = 0;
  slowLeft = 0;
  slowFactor = 1;
  /** 0..1, counts down (white flash). */
  flash = 0;
  wrapped = false;
  private kx = 0;
  private kz = 0;

  constructor(readonly maxHp: number, private flashSeconds = 0.15) {
    this.hp = maxHp;
  }

  get hittable(): boolean {
    return this.maxHp > 0 && !this.wrapped;
  }
  get stunned(): boolean {
    return this.stunLeft > 0;
  }
  /** Walk-speed multiplier from stun / slow. */
  get speedMul(): number {
    return this.stunLeft > 0 ? 0 : this.slowLeft > 0 ? this.slowFactor : 1;
  }

  hit(damage: number, knockX = 0, knockZ = 0): HitResult {
    if (!this.hittable) return 'ignored';
    this.hp = Math.max(0, this.hp - damage);
    this.hurt = true;
    this.flash = 1;
    this.kx += knockX;
    this.kz += knockZ;
    if (this.hp <= 0) {
      this.wrapped = true;
      return 'defeated';
    }
    return 'hurt';
  }

  stun(seconds: number): void {
    if (this.hittable) this.stunLeft = Math.max(this.stunLeft, seconds);
  }

  slow(factor: number, seconds: number): void {
    if (!this.hittable) return;
    this.slowFactor = this.slowLeft > 0 ? Math.min(this.slowFactor, factor) : factor;
    this.slowLeft = Math.max(this.slowLeft, seconds);
  }

  update(dt: number): void {
    this.stunLeft = Math.max(0, this.stunLeft - dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.flash = this.flashSeconds > 0 ? Math.max(0, this.flash - dt / this.flashSeconds) : 0;
  }

  /** Displacement this frame from knockback (decays quickly). */
  takeKnock(dt: number): { dx: number; dz: number } | null {
    if (this.kx === 0 && this.kz === 0) return null;
    const out = { dx: this.kx * dt, dz: this.kz * dt };
    const k = Math.exp(-9 * dt);
    this.kx *= k;
    this.kz *= k;
    if (Math.hypot(this.kx, this.kz) < 0.1) this.kx = this.kz = 0;
    return out;
  }
}
