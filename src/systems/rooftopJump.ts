/**
 * Pure rooftop jump-point and zipline traversal system.
 * - Jump / zipline points are defined in the level JSON.
 * - Triggering requires Santa to stand within `range` of an endpoint (cannot trigger in open space).
 * - Once started, the arcing jump / zipline slide cannot be interrupted until landing.
 * - Landing emits a noise burst (`noise:emitted` via the returned event).
 */
import type { Grid } from '../world/grid';

export type JumpKind = 'jump' | 'zipline';

export interface JumpDef {
  id: string;
  from: [number, number];
  to: [number, number];
  kind: JumpKind;
  duration: number;
  arcHeight: number;
  noise: number;
  oneWay: boolean;
}

export interface JumpPrompt {
  id: string;
  kind: JumpKind;
  label: string;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  def: JumpDef;
}

export interface ActiveJump {
  def: JumpDef;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  elapsed: number;
  duration: number;
}

export interface JumpStepResult {
  x: number;
  z: number;
  y: number;
  facing: number;
  landed: boolean;
  noise: { x: number; z: number; radius: number; source: string } | null;
}

const DEFAULT_RANGE = 1.45;

export class RooftopJumpSystem {
  private active: ActiveJump | null = null;
  /** After a landing, the pad under Santa can't fire straight back (BUGS.md B12). */
  private cooldown = 0;
  static readonly LANDING_COOLDOWN = 0.4;

  constructor(readonly jumps: readonly JumpDef[], readonly range = DEFAULT_RANGE) {}

  get busy(): boolean {
    return this.active !== null;
  }

  get current(): ActiveJump | null {
    return this.active;
  }

  /** Nearest jump/zipline endpoint within `range` of (x, z), or null. */
  nearestPrompt(x: number, z: number): JumpPrompt | null {
    if (this.active) return null;
    let best: JumpPrompt | null = null;
    let bestDist = this.range;
    for (const j of this.jumps) {
      const fx = j.from[0] + 0.5;
      const fz = j.from[1] + 0.5;
      const dFrom = Math.hypot(x - fx, z - fz);
      if (dFrom <= bestDist) {
        bestDist = dFrom;
        best = {
          id: j.id,
          kind: j.kind,
          label: j.kind === 'zipline' ? 'Zipline' : 'Jump',
          fromX: fx,
          fromZ: fz,
          toX: j.to[0] + 0.5,
          toZ: j.to[1] + 0.5,
          def: j,
        };
      }
      if (!j.oneWay) {
        const tx = j.to[0] + 0.5;
        const tz = j.to[1] + 0.5;
        const dTo = Math.hypot(x - tx, z - tz);
        if (dTo <= bestDist) {
          bestDist = dTo;
          best = {
            id: j.id,
            kind: j.kind,
            label: j.kind === 'zipline' ? 'Zipline' : 'Jump',
            fromX: tx,
            fromZ: tz,
            toX: fx,
            toZ: fz,
            def: j,
          };
        }
      }
    }
    return best;
  }

  /** Attempt to start a jump/zipline from (x, z). Returns true only if within a jump point. */
  tryStart(x: number, z: number): boolean {
    if (this.active || this.cooldown > 0) return false;
    const p = this.nearestPrompt(x, z);
    if (!p) return false;
    this.active = {
      def: p.def,
      startX: x,
      startZ: z,
      endX: p.toX,
      endZ: p.toZ,
      elapsed: 0,
      duration: p.def.duration,
    };
    return true;
  }

  /** Advance the active jump/zipline. Uninterruptible until it lands. */
  update(dt: number): JumpStepResult | null {
    const a = this.active;
    if (!a) {
      this.cooldown = Math.max(0, this.cooldown - Math.max(0, dt));
      return null;
    }
    a.elapsed = Math.min(a.duration, a.elapsed + Math.max(0, dt));
    const t = a.duration > 0 ? a.elapsed / a.duration : 1;
    const x = a.startX + (a.endX - a.startX) * t;
    const z = a.startZ + (a.endZ - a.startZ) * t;
    // Jump arcs up; zipline sags gently along a string-light cable.
    const y = a.def.kind === 'zipline'
      ? a.def.arcHeight * (1 - t * 0.15) - Math.sin(t * Math.PI) * 0.45
      : a.def.arcHeight * 4 * t * (1 - t);
    const facing = Math.atan2(a.endX - a.startX, a.endZ - a.startZ);
    const landed = t >= 1;
    const noise = landed && a.def.noise > 0
      ? { x: a.endX, z: a.endZ, radius: a.def.noise, source: a.def.kind === 'zipline' ? 'zipline_land' : 'jump_land' }
      : null;
    if (landed) {
      this.active = null;
      this.cooldown = RooftopJumpSystem.LANDING_COOLDOWN;
    }
    return { x, z, y: Math.max(0, y), facing, landed, noise };
  }
}

/**
 * BFS over walkable grid tiles + jump/zipline edges starting from `start`.
 * Returns the set of reachable tile keys (`"x,z"`).
 */
export function reachableTilesViaJumps(grid: Grid, jumps: readonly JumpDef[], start: [number, number]): Set<string> {
  const key = (x: number, z: number) => `${x},${z}`;
  const outEdges = new Map<string, [number, number][]>();
  const addEdge = (a: [number, number], b: [number, number]) => {
    const k = key(a[0], a[1]);
    if (!outEdges.has(k)) outEdges.set(k, []);
    outEdges.get(k)!.push(b);
  };
  for (const j of jumps) {
    addEdge(j.from, j.to);
    if (!j.oneWay) addEdge(j.to, j.from);
  }
  const visited = new Set<string>();
  const q: [number, number][] = [];
  if (!grid.isSolid(start[0], start[1])) {
    visited.add(key(start[0], start[1]));
    q.push(start);
  }
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  let head = 0;
  while (head < q.length) {
    const [x, z] = q[head++]!;
    for (const [dx, dz] of dirs) {
      const nx = x + dx, nz = z + dz;
      const k = key(nx, nz);
      if (!visited.has(k) && !grid.isSolid(nx, nz)) {
        visited.add(k);
        q.push([nx, nz]);
      }
    }
    const edges = outEdges.get(key(x, z));
    if (edges) {
      for (const [nx, nz] of edges) {
        const k = key(nx, nz);
        if (!visited.has(k) && !grid.isSolid(nx, nz)) {
          visited.add(k);
          q.push([nx, nz]);
        }
      }
    }
  }
  return visited;
}

/** True if any walkable tile orthogonally adjacent to a house footprint is in `reachable`. */
export function canReachHouse(
  grid: Grid,
  reachable: Set<string>,
  tile: [number, number],
  size: [number, number],
): boolean {
  for (let x = tile[0] - 1; x <= tile[0] + size[0]; x++) {
    for (let z = tile[1] - 1; z <= tile[1] + size[1]; z++) {
      if (x >= tile[0] && x < tile[0] + size[0] && z >= tile[1] && z < tile[1] + size[1]) continue;
      if (!grid.isSolid(x, z) && reachable.has(`${x},${z}`)) return true;
    }
  }
  return false;
}
