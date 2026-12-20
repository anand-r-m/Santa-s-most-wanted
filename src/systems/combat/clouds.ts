/**
 * Black coal dust. A CloudField wraps the level's SightGrid: tiles whose centre is inside a live cloud count as
 * opaque, so detection (lineOfSight) and the ground vision cones both stop at the dust — and a Santa standing inside
 * is hidden. Tile-resolution on purpose: it reuses the DDA raycast with no extra code in detection.
 */
import type { SightGrid } from '../../world/sight';

export interface Cloud {
  x: number;
  z: number;
  radius: number;
  /** Seconds left. */
  left: number;
  total: number;
}

export class CloudField implements SightGrid {
  readonly clouds: Cloud[] = [];

  constructor(private base: SightGrid) {}

  add(x: number, z: number, radius: number, seconds: number): Cloud {
    const c = { x, z, radius, left: seconds, total: seconds };
    this.clouds.push(c);
    return c;
  }

  update(dt: number): void {
    for (const c of this.clouds) c.left -= dt;
    for (let i = this.clouds.length - 1; i >= 0; i--) if (this.clouds[i]!.left <= 0) this.clouds.splice(i, 1);
  }

  /** Is the point inside any live cloud? */
  covers(x: number, z: number): boolean {
    for (const c of this.clouds) if (Math.hypot(x - c.x, z - c.z) <= c.radius) return true;
    return false;
  }

  isOpaque(x: number, z: number): boolean {
    return this.base.isOpaque(x, z) || (this.clouds.length > 0 && this.covers(x + 0.5, z + 0.5));
  }

  clear(): void {
    this.clouds.length = 0;
  }
}
