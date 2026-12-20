/** Snowballs (straight, fast) and the lobbed coal bomb. Pure flight maths; hits are decided by the caller's targets. */

export interface Hitbox {
  id: string;
  x: number;
  z: number;
  r: number;
}

export interface Snowball {
  x: number;
  z: number;
  vx: number;
  vz: number;
  left: number;
  alive: boolean;
  /** Whatever the caller wants back when it lands (damage, kind…). */
  data?: unknown;
}

export interface SnowballEnd {
  ball: Snowball;
  /** Target id, or null when it hit a wall / ran out of range. */
  hitId: string | null;
}

/** Fan of `count` directions around (dx,dz), `fanDeg` wide in total. */
export function fanDirections(dx: number, dz: number, count: number, fanDeg: number): { x: number; z: number }[] {
  const base = Math.atan2(dx, dz);
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    const a = base + (count === 1 ? 0 : ((i / (count - 1)) - 0.5) * ((fanDeg * Math.PI) / 180));
    out.push({ x: Math.sin(a), z: Math.cos(a) });
  }
  return out;
}

export class Snowballs {
  readonly balls: Snowball[] = [];

  spawn(x: number, z: number, dir: { x: number; z: number }, speed: number, range: number, data?: unknown): Snowball {
    const b: Snowball = { x, z, vx: dir.x * speed, vz: dir.z * speed, left: range, alive: true, data };
    this.balls.push(b);
    return b;
  }

  /** Moves every ball (sub-stepped so fast balls can't skip a target). Returns the balls that ended this frame. */
  update(dt: number, isSolid: (x: number, z: number) => boolean, targets: readonly Hitbox[], ballRadius: number): SnowballEnd[] {
    const ended: SnowballEnd[] = [];
    for (const b of this.balls) {
      const speed = Math.hypot(b.vx, b.vz);
      const steps = Math.max(1, Math.ceil((speed * dt) / 0.25));
      const h = dt / steps;
      for (let i = 0; i < steps && b.alive; i++) {
        b.x += b.vx * h;
        b.z += b.vz * h;
        b.left -= speed * h;
        const hit = targets.find((t) => Math.hypot(t.x - b.x, t.z - b.z) <= t.r + ballRadius);
        if (hit) {
          b.alive = false;
          ended.push({ ball: b, hitId: hit.id });
        } else if (b.left <= 0 || isSolid(Math.floor(b.x), Math.floor(b.z))) {
          b.alive = false;
          ended.push({ ball: b, hitId: null });
        }
      }
    }
    for (let i = this.balls.length - 1; i >= 0; i--) if (!this.balls[i]!.alive) this.balls.splice(i, 1);
    return ended;
  }
}

export interface Bomb {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  t: number;
  dur: number;
  arc: number;
}

/** Position and height of a bomb at its current time. */
export function bombPose(b: Bomb): { x: number; z: number; y: number } {
  const k = Math.min(1, b.t / b.dur);
  return { x: b.x0 + (b.x1 - b.x0) * k, z: b.z0 + (b.z1 - b.z0) * k, y: 4 * b.arc * k * (1 - k) + 0.4 };
}

export class Bombs {
  readonly bombs: Bomb[] = [];

  lob(x0: number, z0: number, x1: number, z1: number, dur: number, arc: number): Bomb {
    const b = { x0, z0, x1, z1, t: 0, dur, arc };
    this.bombs.push(b);
    return b;
  }

  /** Returns the bombs that landed this frame. */
  update(dt: number): Bomb[] {
    const landed: Bomb[] = [];
    for (const b of this.bombs) {
      b.t += dt;
      if (b.t >= b.dur) landed.push(b);
    }
    for (const b of landed) this.bombs.splice(this.bombs.indexOf(b), 1);
    return landed;
  }
}

/** Ids of the circles within `radius` of (x,z) (edge-to-edge). */
export function inRadius(x: number, z: number, radius: number, targets: readonly Hitbox[]): Hitbox[] {
  return targets.filter((t) => Math.hypot(t.x - x, t.z - z) <= radius + t.r);
}
