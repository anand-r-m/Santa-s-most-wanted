/**
 * Walks an enemy to its brain's goal on the grid: A* path (smoothed), throttled repaths, AABB collision.
 * Pure logic. `arrived` is true only while it has a goal and has reached it (or the goal is unreachable).
 */
import type { Grid } from '../../world/grid';
import { moveAndCollide } from '../../world/collision';
import { findPath, nearestFree, smoothPath } from '../../world/pathfinding';
import type { Pt } from './brain';

/** A goal that moved further than this needs a new path (otherwise the last waypoint just slides). */
const REPATH_DIST = 1.5;
const REACH = 0.2;

export class Mover {
  vx = 0;
  vz = 0;
  arrived = false;
  path: [number, number][] = [];
  /** Paths computed so far (debug / tests: proves throttling). */
  repaths = 0;
  private i = 0;
  private goal: Pt | null = null;
  private pathGoal: Pt | null = null;
  private cooldown = 0;

  constructor(private grid: Grid, public x: number, public z: number, readonly half: number, readonly repathSeconds: number) {}

  get hasGoal(): boolean {
    return this.goal !== null;
  }

  setGoal(goal: Pt | null): void {
    if (!goal) {
      this.goal = null;
      this.path = [];
      this.arrived = false;
      return;
    }
    const prev = this.goal;
    if (!prev || Math.hypot(prev.x - goal.x, prev.z - goal.z) > REACH) this.arrived = false;
    this.goal = { x: goal.x, z: goal.z };
  }

  update(dt: number, speed: number): void {
    this.cooldown -= dt;
    this.vx = this.vz = 0;
    const g = this.goal;
    if (!g) return;
    const far = !this.pathGoal || Math.hypot(this.pathGoal.x - g.x, this.pathGoal.z - g.z) > REPATH_DIST;
    // No path yet: path now if the goal is new, else wait out the throttle. Stale path: throttled repath.
    const noPath = this.path.length === 0 && !this.arrived;
    if ((noPath && (far || this.cooldown <= 0)) || (this.path.length > 0 && far && this.cooldown <= 0)) this.repath(g);
    else if (this.path.length > 0) {
      // Small goal drift (a chased target): slide the final waypoint instead of a new A*.
      const last = this.path[this.path.length - 1]!;
      last[0] = g.x;
      last[1] = g.z;
    }
    if (this.arrived || speed <= 0) return;
    let step = speed * dt;
    while (this.i < this.path.length && step > 0) {
      const [tx, tz] = this.path[this.i]!;
      const dx = tx - this.x, dz = tz - this.z;
      const d = Math.hypot(dx, dz);
      if (d <= REACH) {
        this.i++;
        continue;
      }
      const s = Math.min(step, d);
      const r = moveAndCollide(this.grid, this.x, this.z, (dx / d) * s, (dz / d) * s, this.half);
      this.vx = (r.x - this.x) / dt;
      this.vz = (r.z - this.z) / dt;
      this.x = r.x;
      this.z = r.z;
      step -= s;
      if (r.hitX && r.hitZ) break;
    }
    if (this.i >= this.path.length) {
      this.arrived = true;
      this.path = [];
    }
  }

  private repath(g: Pt): void {
    this.cooldown = this.repathSeconds;
    this.pathGoal = { x: g.x, z: g.z };
    this.repaths++;
    const start = nearestFree(this.grid, Math.floor(this.x), Math.floor(this.z), 1);
    const end = nearestFree(this.grid, Math.floor(g.x), Math.floor(g.z), 3);
    const tiles = start && end ? findPath(this.grid, start, end) : [];
    if (tiles.length === 0) {
      // Unreachable: give up so the brain moves on.
      this.path = [];
      this.arrived = true;
      return;
    }
    const pts = smoothPath(this.grid, tiles, this.half);
    pts[0] = [this.x, this.z];
    const endFree = !this.grid.isSolid(Math.floor(g.x), Math.floor(g.z));
    if (endFree) pts[pts.length - 1] = [g.x, g.z];
    this.path = pts;
    this.i = 1;
    this.arrived = pts.length <= 1 && Math.hypot(g.x - this.x, g.z - this.z) <= REACH;
  }
}
