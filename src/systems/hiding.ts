/**
 * Hiding spots (interior). Pure logic: Santa is hidden while he is tiptoeing (or standing still) within
 * `range` metres of a hide footprint (hide-flagged furniture, the tree). Hidden = invisible to watchers
 * (not while the parent is already chasing). Walls and opaque furniture block sight on their own.
 */
import type { HideRect } from '../world/roomPlan';

/** Distance from a point to the rectangle (0 inside it). */
export function distToRect(x: number, z: number, r: HideRect): number {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/** The nearest hide spot within range, if any. */
export function hideSpotAt(hides: readonly HideRect[], x: number, z: number, range: number): HideRect | null {
  let best: HideRect | null = null;
  let bd = range;
  for (const h of hides) {
    const d = distToRect(x, z, h);
    if (d <= bd) {
      best = h;
      bd = d;
    }
  }
  return best;
}

/** Tiptoeing: at or below the tiptoe top speed (with a little slack). */
export function isTiptoeing(speed: number, tiptoeSpeed: number): boolean {
  return speed <= tiptoeSpeed * 1.08;
}
