/**
 * Pure apartment interior hazards (R2 Big City):
 * - CatHazard: wanders, never alerts the parent directly, but if Santa gets close it meows (noise burst)
 *   and follows him for a few seconds while continuing to meow at intervals.
 * - SmartSpeakerHazard: static listener with a hearing radius. Loud noise near it triggers
 *   "SANTA DETECTED" (a big noise burst + parent alerted) and lights up its glowing ring.
 */

export interface HazardNoise {
  x: number;
  z: number;
  radius: number;
  source: string;
}

export interface CatConfig {
  triggerRadius: number;
  followSeconds: number;
  meowInterval: number;
  meowRadius: number;
  speed: number;
  wanderRadius: number;
}

export const DEFAULT_CAT_CONFIG: CatConfig = {
  triggerRadius: 2.2,
  followSeconds: 4.5,
  meowInterval: 1.5,
  meowRadius: 4.2,
  speed: 1.75,
  wanderRadius: 2.0,
};

export class CatHazard {
  x: number;
  z: number;
  facing = 0;
  following = false;
  followLeft = 0;
  meowCooldown = 0;
  private wanderAngle = 0;
  private wanderTimer = 0;

  constructor(
    readonly homeX: number,
    readonly homeZ: number,
    readonly cfg: CatConfig = DEFAULT_CAT_CONFIG,
    private isSolid: (tx: number, tz: number) => boolean = () => false,
  ) {
    this.x = homeX;
    this.z = homeZ;
  }

  /** Step with per-axis sliding: the cat never walks into walls or furniture (BUGS.md B14). */
  private step(dx: number, dz: number): void {
    if (!this.isSolid(Math.floor(this.x + dx), Math.floor(this.z))) this.x += dx;
    if (!this.isSolid(Math.floor(this.x), Math.floor(this.z + dz))) this.z += dz;
  }

  /** Never alerts the parent directly — only returns noise bursts (meows) to emit on the bus. */
  update(dt: number, santaX: number, santaZ: number, santaActive: boolean): HazardNoise | null {
    this.meowCooldown = Math.max(0, this.meowCooldown - dt);
    const dist = Math.hypot(santaX - this.x, santaZ - this.z);
    let noise: HazardNoise | null = null;

    if (santaActive && !this.following && dist <= this.cfg.triggerRadius) {
      this.following = true;
      this.followLeft = this.cfg.followSeconds;
      this.meowCooldown = this.cfg.meowInterval;
      noise = { x: this.x, z: this.z, radius: this.cfg.meowRadius, source: 'cat_meow' };
    }

    if (this.following) {
      this.followLeft -= dt;
      if (dist > 0.65) {
        const dx = (santaX - this.x) / dist;
        const dz = (santaZ - this.z) / dist;
        this.step(dx * this.cfg.speed * dt, dz * this.cfg.speed * dt);
        this.facing = Math.atan2(dx, dz);
      }
      if (!noise && this.meowCooldown <= 0) {
        this.meowCooldown = this.cfg.meowInterval;
        noise = { x: this.x, z: this.z, radius: this.cfg.meowRadius, source: 'cat_meow' };
      }
      if (this.followLeft <= 0) {
        this.following = false;
      }
    } else {
      // Gentle wander around home position.
      this.wanderTimer += dt;
      if (this.wanderTimer > 2.4) {
        this.wanderTimer = 0;
        this.wanderAngle += 2.1;
      }
      const tx = this.homeX + Math.cos(this.wanderAngle) * this.cfg.wanderRadius * 0.6;
      const tz = this.homeZ + Math.sin(this.wanderAngle) * this.cfg.wanderRadius * 0.6;
      const d = Math.hypot(tx - this.x, tz - this.z);
      if (d > 0.1) {
        const dx = (tx - this.x) / d;
        const dz = (tz - this.z) / d;
        const sp = this.cfg.speed * 0.35 * dt;
        this.step(dx * Math.min(sp, d), dz * Math.min(sp, d));
        this.facing = Math.atan2(dx, dz);
      }
    }
    return noise;
  }
}

export interface SmartSpeakerConfig {
  listenRadius: number;
  minNoiseRadius: number;
  alertRadius: number;
  cooldownSeconds: number;
}

export const DEFAULT_SPEAKER_CONFIG: SmartSpeakerConfig = {
  listenRadius: 4.5,
  minNoiseRadius: 2.0,
  alertRadius: 12.0,
  cooldownSeconds: 6.0,
};

export class SmartSpeakerHazard {
  cooldownLeft = 0;
  alertFlashLeft = 0;

  constructor(readonly x: number, readonly z: number, readonly cfg: SmartSpeakerConfig = DEFAULT_SPEAKER_CONFIG) {}

  get alerted(): boolean {
    return this.alertFlashLeft > 0;
  }

  /** Ring glow factor (0..1+) for the renderer. */
  get glow(): number {
    return this.alerted ? 2.4 : this.cooldownLeft > 0 ? 0.6 : 1.3;
  }

  update(dt: number): void {
    this.cooldownLeft = Math.max(0, this.cooldownLeft - dt);
    this.alertFlashLeft = Math.max(0, this.alertFlashLeft - dt);
  }

  /**
   * React to an indoor noise event. If loud enough and within hearing radius,
   * returns the big "SANTA DETECTED" noise burst that alerts the parent.
   */
  hear(n: HazardNoise): { announce: string; noise: HazardNoise } | null {
    if (n.source === 'smart_speaker') return null;
    if (this.cooldownLeft > 0) return null;
    if (n.radius < this.cfg.minNoiseRadius) return null;
    const dist = Math.hypot(n.x - this.x, n.z - this.z);
    if (dist > this.cfg.listenRadius) return null;
    this.cooldownLeft = this.cfg.cooldownSeconds;
    this.alertFlashLeft = 2.0;
    return {
      announce: 'SANTA DETECTED',
      noise: { x: this.x, z: this.z, radius: this.cfg.alertRadius, source: 'smart_speaker' },
    };
  }
}
