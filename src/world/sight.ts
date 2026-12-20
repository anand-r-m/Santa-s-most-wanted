/**
 * Grid line of sight. A ray walks tile by tile (Amanatides–Woo DDA) and stops at the first opaque tile
 * (houses, trees). Fences and lamps are solid but not opaque, so watchers see over them. Pure logic.
 */

export interface SightGrid {
  isOpaque(x: number, z: number): boolean;
}

/**
 * Distance from (x, z) along the unit direction (dx, dz) to the first opaque tile, capped at maxDist.
 * The tile the ray starts in never blocks (a watcher standing at a wall still sees out).
 */
export function raycast(grid: SightGrid, x: number, z: number, dx: number, dz: number, maxDist: number): number {
  let tx = Math.floor(x);
  let tz = Math.floor(z);
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tMaxX = dx !== 0 ? (dx > 0 ? tx + 1 - x : x - tx) * tDeltaX : Infinity;
  let tMaxZ = dz !== 0 ? (dz > 0 ? tz + 1 - z : z - tz) * tDeltaZ : Infinity;
  for (;;) {
    let t: number;
    if (tMaxX < tMaxZ) {
      t = tMaxX;
      tMaxX += tDeltaX;
      tx += stepX;
    } else {
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      tz += stepZ;
    }
    if (t >= maxDist) return maxDist;
    if (grid.isOpaque(tx, tz)) return t;
  }
}

/** True if nothing opaque lies between the two points. */
export function lineOfSight(grid: SightGrid, ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  if (d < 1e-6) return true;
  return raycast(grid, ax, az, (bx - ax) / d, (bz - az) / d, d) >= d;
}

/** Smallest signed difference a − b, in (−π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Yaw convention shared by all entities: 0 faces +z, π/2 faces +x. */
export function yawTo(ax: number, az: number, bx: number, bz: number): number {
  return Math.atan2(bx - ax, bz - az);
}
