/** Where a reinforcement may appear: far from Santa, off screen, and (if at all possible) able to walk to him. */
import { reachFrom, type Tile, type WalkGrid } from '../world/pathfinding';

export interface SpawnQuery {
  grid: WalkGrid;
  /** Authored spawn points of the level. */
  points: readonly Tile[];
  px: number;
  pz: number;
  minDist: number;
  /** True when a spot is inside or near the current view. */
  inView: (x: number, z: number) => boolean;
}

export interface SpawnSpot { tile: Tile; /** Second patrol point when Santa can't be reached from here (another roof). */ patrol: Tile | null }

/**
 * Nearest valid spot, in this order: an authored point that can walk to Santa, any tile that can walk to Santa, an
 * authored point elsewhere (it then guards that roof). `null` = nowhere is far enough and hidden: try again later.
 */
export function reinforcementSpot(q: SpawnQuery): SpawnSpot | null {
  const reach = reachFrom(q.grid, [Math.floor(q.px), Math.floor(q.pz)]);
  const dist = (t: Tile) => Math.hypot(t[0] + 0.5 - q.px, t[1] + 0.5 - q.pz);
  const nearest = (list: readonly Tile[]): Tile | null => {
    let best: Tile | null = null;
    for (const t of list) {
      if (dist(t) >= q.minDist && (!best || dist(t) < dist(best)) && !q.inView(t[0] + 0.5, t[1] + 0.5)) best = t;
    }
    return best;
  };
  const tiles: Tile[] = [];
  for (let z = 0; z < q.grid.h; z++) for (let x = 0; x < q.grid.w; x++) if (reach(x, z)) tiles.push([x, z]);
  const walkIn = nearest(q.points.filter((p) => reach(p[0], p[1]))) ?? nearest(tiles);
  if (walkIn) return { tile: walkIn, patrol: null };
  const away = nearest(q.points);
  if (!away) return null;
  const there = reachFrom(q.grid, away);
  for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [4, 0], [-4, 0], [0, 4], [0, -4]] as const) {
    if (there(away[0] + dx, away[1] + dz)) return { tile: away, patrol: [away[0] + dx, away[1] + dz] };
  }
  return { tile: away, patrol: null };
}
