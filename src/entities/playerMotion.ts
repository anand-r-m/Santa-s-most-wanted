import type { Grid } from '../world/grid';
import { moveAndCollide } from '../world/collision';
import type { PlayerConfig } from './playerConfig';

/** Blend weights for the idle / walk / run clips from ground speed. Always sums to 1. */
export function animWeights(speed: number, walk: number, run: number): { idle: number; walk: number; run: number } {
  if (speed <= 0) return { idle: 1, walk: 0, run: 0 };
  if (speed < walk) {
    const t = speed / walk;
    return { idle: 1 - t, walk: t, run: 0 };
  }
  const t = Math.min(1, (speed - walk) / (run - walk));
  return { idle: 0, walk: 1 - t, run: t };
}

function approachAngle(cur: number, target: number, maxStep: number): number {
  let d = (target - cur) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= maxStep ? target : cur + Math.sign(d) * maxStep;
}

/** Player kinematics on the grid. Pure logic (no Three.js) so it is unit-tested. World axes: x, z. */
export class PlayerMotion {
  vx = 0;
  vz = 0;
  /** Yaw: 0 faces +z. */
  facing = 0;
  dashTime = 0;
  dashCooldown = 0;
  invulnTime = 0;
  private dashX = 0;
  private dashZ = 0;

  constructor(readonly cfg: PlayerConfig, readonly grid: Grid, public x: number, public z: number) {}

  get dashing(): boolean {
    return this.dashTime > 0;
  }
  /** Used by combat (M6): true during the dash i-frames. */
  get invulnerable(): boolean {
    return this.invulnTime > 0;
  }
  get dashReady(): boolean {
    return this.dashCooldown <= 0 && !this.dashing;
  }
  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  /** Instant velocity change (melee lurch, hurt knockback). Decays through the normal accel/decel. */
  impulse(vx: number, vz: number): void {
    this.vx += vx;
    this.vz += vz;
  }

  /**
   * @param mx,mz desired direction in world space, length ≤ 1 (stick deflection scales speed)
   * @returns true on the frame a dash starts
   */
  update(dt: number, mx: number, mz: number, wantDash: boolean): boolean {
    const c = this.cfg;
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invulnTime = Math.max(0, this.invulnTime - dt);
    this.dashTime = Math.max(0, this.dashTime - dt);

    let dashed = false;
    if (wantDash && this.dashReady) {
      let dx = mx;
      let dz = mz;
      if (Math.hypot(dx, dz) < 0.1) {
        dx = Math.sin(this.facing);
        dz = Math.cos(this.facing);
      }
      const l = Math.hypot(dx, dz);
      this.dashX = dx / l;
      this.dashZ = dz / l;
      this.dashTime = c.dash.duration;
      this.dashCooldown = c.dash.cooldown;
      this.invulnTime = c.dash.invuln;
      dashed = true;
    }

    if (this.dashing) {
      this.vx = this.dashX * c.dash.speed;
      this.vz = this.dashZ * c.dash.speed;
    } else {
      const tx = mx * c.runSpeed;
      const tz = mz * c.runSpeed;
      const ex = tx - this.vx;
      const ez = tz - this.vz;
      const el = Math.hypot(ex, ez);
      if (el > 1e-6) {
        const rate = Math.hypot(tx, tz) > 0.01 ? c.accel : c.decel;
        const k = Math.min(1, (rate * dt) / el);
        this.vx += ex * k;
        this.vz += ez * k;
      }
    }

    const r = moveAndCollide(this.grid, this.x, this.z, this.vx * dt, this.vz * dt, c.radius);
    this.x = r.x;
    this.z = r.z;
    if (r.hitX) this.vx = 0;
    if (r.hitZ) this.vz = 0;
    if (r.hitX && r.hitZ) this.dashTime = 0;

    if (this.speed > 0.3) this.facing = approachAngle(this.facing, Math.atan2(this.vx, this.vz), c.turnRate * dt);
    return dashed;
  }
}
