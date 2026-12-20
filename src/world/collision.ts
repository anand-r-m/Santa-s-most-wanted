import type { Grid } from './grid';

export interface MoveResult {
  x: number;
  z: number;
  hitX: boolean;
  hitZ: boolean;
}

const EPS = 1e-4;
const SHRINK = 1e-6;

/** Is any tile overlapped by the AABB (cx±half, cz±half) solid? */
export function overlapsSolid(grid: Grid, cx: number, cz: number, half: number): boolean {
  const x0 = Math.floor(cx - half + SHRINK);
  const x1 = Math.floor(cx + half - SHRINK);
  const z0 = Math.floor(cz - half + SHRINK);
  const z1 = Math.floor(cz + half - SHRINK);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (grid.isSolid(x, z)) return true;
  return false;
}

/**
 * Move a square AABB (half-extent `half`) by (dx, dz) against solid tiles, axis by axis so it slides
 * along walls. Long moves are sub-stepped (≤ maxStep) so fast dashes can't tunnel through 1 m tiles.
 * The start position must not already overlap a solid tile.
 */
export function moveAndCollide(grid: Grid, x: number, z: number, dx: number, dz: number, half: number, maxStep = 0.25): MoveResult {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / maxStep));
  const sx = dx / n;
  const sz = dz / n;
  let hitX = false;
  let hitZ = false;
  for (let i = 0; i < n; i++) {
    if (sx !== 0) {
      const nx = x + sx;
      const edge = Math.floor(sx > 0 ? nx + half : nx - half);
      const z0 = Math.floor(z - half + SHRINK);
      const z1 = Math.floor(z + half - SHRINK);
      let blocked = false;
      for (let tz = z0; tz <= z1 && !blocked; tz++) blocked = grid.isSolid(edge, tz);
      if (blocked) {
        x = sx > 0 ? edge - half - EPS : edge + 1 + half + EPS;
        hitX = true;
      } else x = nx;
    }
    if (sz !== 0) {
      const nz = z + sz;
      const edge = Math.floor(sz > 0 ? nz + half : nz - half);
      const x0 = Math.floor(x - half + SHRINK);
      const x1 = Math.floor(x + half - SHRINK);
      let blocked = false;
      for (let tx = x0; tx <= x1 && !blocked; tx++) blocked = grid.isSolid(tx, edge);
      if (blocked) {
        z = sz > 0 ? edge - half - EPS : edge + 1 + half + EPS;
        hitZ = true;
      } else z = nz;
    }
  }
  return { x, z, hitX, hitZ };
}
