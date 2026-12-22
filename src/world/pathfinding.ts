/**
 * A* on the tile grid: 8 directions, no corner cutting (a diagonal needs both side tiles free),
 * octile heuristic, binary heap. Returns tile coords from start to goal (both included), or [] if unreachable.
 * Plus helpers to snap a blocked goal to the nearest free tile and to smooth a path into straight runs.
 */

export interface WalkGrid {
  readonly w: number;
  readonly h: number;
  isSolid(x: number, z: number): boolean;
}

export type Tile = [number, number];

/** Every tile a walker (no jumps) can reach from `start`: 4-way flood fill (= 8-way without corner cutting). */
export function reachFrom(grid: WalkGrid, start: Tile): (x: number, z: number) => boolean {
  const seen = new Uint8Array(grid.w * grid.h);
  const ok = (x: number, z: number) => x >= 0 && z >= 0 && x < grid.w && z < grid.h && !grid.isSolid(x, z);
  const stack: number[] = [];
  if (ok(start[0], start[1])) {
    seen[start[1] * grid.w + start[0]] = 1;
    stack.push(start[0], start[1]);
  }
  while (stack.length) {
    const z = stack.pop()!, x = stack.pop()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, nz = z + dz;
      if (!ok(nx, nz) || seen[nz * grid.w + nx]) continue;
      seen[nz * grid.w + nx] = 1;
      stack.push(nx, nz);
    }
  }
  return (x, z) => {
    const tx = Math.floor(x), tz = Math.floor(z);
    return tx >= 0 && tz >= 0 && tx < grid.w && tz < grid.h && seen[tz * grid.w + tx] === 1;
  };
}

const SQRT2 = Math.SQRT2;
const DIRS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size(): number { return this.items.length; }
  push(item: number, key: number): void {
    const a = this.items, k = this.keys;
    let i = a.length;
    a.push(item);
    k.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      a[i] = a[p]!; k[i] = k[p]!;
      i = p;
    }
    a[i] = item; k[i] = key;
  }
  pop(): number {
    const a = this.items, k = this.keys;
    const top = a[0]!;
    const last = a.pop()!, lk = k.pop()!;
    const n = a.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i, mk = lk;
        if (l < n && k[l]! < mk) { m = l; mk = k[l]!; }
        if (r < n && k[r]! < mk) m = r;
        if (m === i) break;
        a[i] = a[m]!; k[i] = k[m]!;
        i = m;
      }
      a[i] = last; k[i] = lk;
    }
    return top;
  }
}

function octile(ax: number, az: number, bx: number, bz: number): number {
  const dx = Math.abs(ax - bx), dz = Math.abs(az - bz);
  return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz);
}

/** `maxNodes` caps the work per call (pathfinding is throttled, but a bad goal shouldn't stall a frame). */
export function findPath(grid: WalkGrid, start: Tile, goal: Tile, maxNodes = 5000): Tile[] {
  const { w, h } = grid;
  const [sx, sz] = start, [gx, gz] = goal;
  if (grid.isSolid(gx, gz) || !inside(grid, sx, sz)) return [];
  if (sx === gx && sz === gz) return [[sx, sz]];
  const n = w * h;
  const g = new Float32Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new MinHeap();
  const si = sz * w + sx, gi = gz * w + gx;
  g[si] = 0;
  open.push(si, octile(sx, sz, gx, gz));
  let expanded = 0;
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === gi) return rebuild(from, cur, w);
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (++expanded > maxNodes) return [];
    const cx = cur % w, cz = (cur / w) | 0;
    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx, nz = cz + dz;
      if (grid.isSolid(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (grid.isSolid(cx + dx, cz) || grid.isSolid(cx, cz + dz))) continue;
      const ni = nz * w + nx;
      if (closed[ni]) continue;
      const ng = g[cur]! + cost;
      if (ng < g[ni]!) {
        g[ni] = ng;
        from[ni] = cur;
        open.push(ni, ng + octile(nx, nz, gx, gz));
      }
    }
  }
  return [];
}

function inside(grid: WalkGrid, x: number, z: number): boolean {
  return x >= 0 && z >= 0 && x < grid.w && z < grid.h;
}

function rebuild(from: Int32Array, end: number, w: number): Tile[] {
  const out: Tile[] = [];
  for (let i = end; i !== -1; i = from[i]!) out.push([i % w, (i / w) | 0]);
  return out.reverse();
}

/** The free tile nearest to (x, z) by ring search (the tile itself if free). Null if none within maxRing. */
export function nearestFree(grid: WalkGrid, x: number, z: number, maxRing = 4): Tile | null {
  if (!grid.isSolid(x, z)) return [x, z];
  for (let r = 1; r <= maxRing; r++) {
    let best: Tile | null = null;
    let bd = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || grid.isSolid(x + dx, z + dz)) continue;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = [x + dx, z + dz]; }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Can a body of half-extent `half` walk straight from a to b (world coords)? Samples every 0.2 m. */
export function clearLine(grid: WalkGrid, ax: number, az: number, bx: number, bz: number, half: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(d / 0.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    for (const [ox, oz] of [[-half, -half], [half, -half], [-half, half], [half, half]] as const) {
      if (grid.isSolid(Math.floor(x + ox), Math.floor(z + oz))) return false;
    }
  }
  return true;
}

/** Tile path → world waypoints (tile centres), dropping every point a straight walk can skip. */
export function smoothPath(grid: WalkGrid, tiles: Tile[], half: number): [number, number][] {
  const pts = tiles.map(([x, z]) => [x + 0.5, z + 0.5] as [number, number]);
  if (pts.length <= 2) return pts;
  const out: [number, number][] = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clearLine(grid, pts[i]![0], pts[i]![1], pts[j]![0], pts[j]![1], half)) j--;
    out.push(pts[j]!);
    i = j;
  }
  return out;
}
