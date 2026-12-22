/**
 * Route-time estimate for a region (balance tool + test): the best order to visit every target house from the player start,
 * walking time on the real grid + the chimney trips + the interior walk (spawn → letter → tree → fireplace) + reading, picking and riddles.
 * Pure logic; the numbers for the "careful first-time player" live in data/balance.json.
 */
import { V, type Json } from '../data/validate';
import type { Level } from '../world/levelLoader';
import { findPath, type Tile } from '../world/pathfinding';
import { planRoom } from '../world/roomPlan';
import { pickTemplate } from '../world/roomPlan';
import type { RoomTemplate } from '../world/roomTemplate';
import type { InteriorConfig } from './interiorConfig';

export interface BalanceConfig {
  exteriorSpeedFactor: number;
  waitSecondsPerHouse: number;
  interiorSpeedFactor: number;
  readLetterSeconds: number;
  pickGiftSeconds: number;
  riddleSeconds: number;
  pathWiggle: number;
  targetFraction: [number, number];
}

export function parseBalance(raw: Json, file = 'balance.json'): BalanceConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const f = v.vec2(o.targetFraction, 'targetFraction');
  return {
    exteriorSpeedFactor: v.num(o.exteriorSpeedFactor, 'exteriorSpeedFactor', 0.1, 1),
    waitSecondsPerHouse: v.num(o.waitSecondsPerHouse, 'waitSecondsPerHouse', 0),
    interiorSpeedFactor: v.num(o.interiorSpeedFactor, 'interiorSpeedFactor', 0.1, 1),
    readLetterSeconds: v.num(o.readLetterSeconds, 'readLetterSeconds', 0),
    pickGiftSeconds: v.num(o.pickGiftSeconds, 'pickGiftSeconds', 0),
    riddleSeconds: v.num(o.riddleSeconds, 'riddleSeconds', 0),
    pathWiggle: v.num(o.pathWiggle, 'pathWiggle', 1),
    targetFraction: [f[0], f[1]],
  };
}

export interface HouseLeg { id: string; walk: number; interior: number; total: number }
export interface RouteEstimate {
  order: string[];
  legs: HouseLeg[];
  seconds: number;
  /** estimate / dawnSeconds */
  fraction: number;
}

export const pathLength = (p: readonly Tile[]): number => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : s), 0);

/** Walkable tiles whose centre is within the delivery range (+ half a tile) of the chimney centre. */
export function approachTiles(level: Level, houseId: string, range: number): Tile[] {
  const h = level.houses.find((x) => x.id === houseId)!;
  const cx = h.tile[0] + h.chimney[0] + 0.5, cz = h.tile[1] + h.chimney[1] + 0.5;
  const out: Tile[] = [];
  const r = Math.ceil(range + 1);
  for (let z = Math.floor(cz) - r; z <= Math.floor(cz) + r; z++)
    for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++)
      if (!level.grid.isSolid(x, z) && Math.hypot(x + 0.5 - cx, z + 0.5 - cz) <= range + 0.5) out.push([x, z]);
  return out;
}

/** Tiles a rooftop jump / zipline costs in the estimate: line up, press E, fly. */
const JUMP_TILES = 8;

/** Walking distance (tiles) from `from` to everywhere, crossing rooftop jumps (R2). Dijkstra on 8 neighbours, no corner cutting. */
function distanceField(level: Level, from: Tile): Map<string, number> {
  const g = level.grid, key = (x: number, z: number) => `${x},${z}`;
  const links = new Map<string, Tile[]>();
  const link = (a: Tile, b: Tile) => links.set(key(...a), [...(links.get(key(...a)) ?? []), b]);
  for (const j of level.jumps) {
    link(j.from, j.to);
    if (!j.oneWay) link(j.to, j.from);
  }
  const dist = new Map<string, number>([[key(...from), 0]]);
  const open: { t: Tile; d: number }[] = [{ t: from, d: 0 }];
  while (open.length > 0) {
    open.sort((a, b) => b.d - a.d);
    const { t: [x, z], d } = open.pop()!;
    if (d > dist.get(key(x, z))!) continue;
    const go = (nx: number, nz: number, c: number) => {
      if (d + c >= (dist.get(key(nx, nz)) ?? Infinity)) return;
      dist.set(key(nx, nz), d + c);
      open.push({ t: [nx, nz], d: d + c });
    };
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if ((!dx && !dz) || g.isSolid(x + dx, z + dz) || g.isSolid(x + dx, z) || g.isSolid(x, z + dz)) continue;
      go(x + dx, z + dz, Math.hypot(dx, dz));
    }
    for (const [nx, nz] of links.get(key(x, z)) ?? []) go(nx, nz, JUMP_TILES);
  }
  return dist;
}

/** Shortest walk (tiles) from `from` to any approach tile of the house, or Infinity. */
export function walkTo(level: Level, from: Tile, houseId: string, range: number): { length: number; at: Tile | null } {
  let best = { length: Infinity, at: null as Tile | null };
  if (level.jumps.length > 0) {
    const field = distanceField(level, from);
    for (const t of approachTiles(level, houseId, range)) {
      const d = field.get(`${t[0]},${t[1]}`) ?? Infinity;
      if (d < best.length) best = { length: d, at: t };
    }
    return best;
  }
  for (const t of approachTiles(level, houseId, range)) {
    const p = findPath(level.grid, from, t, 20000);
    if (p.length === 0) continue;
    const len = pathLength(p);
    if (len < best.length) best = { length: len, at: t };
  }
  return best;
}

/** Seconds spent inside one house: chimney trip + walk spawn → bedside letter → tree → fireplace + reading/picking. */
export function interiorSeconds(template: RoomTemplate, seed: string, easy: boolean, I: InteriorConfig, B: BalanceConfig, walkSpeed: number): number {
  const plan = planRoom(template, seed, easy ? I.easy : undefined);
  const g = plan.grid;
  const lt: Tile = [Math.floor(plan.letter.x), Math.floor(plan.letter.z)];
  const beside = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dx, dz]): Tile => [lt[0] + dx, lt[1] + dz]).filter(([x, z]) => !g.isSolid(x, z));
  const leg = (a: Tile, b: Tile) => Math.min(...(Array.isArray(b[0]) ? (b as unknown as Tile[]) : [b]).map((t) => pathLength(findPath(g, a, t))));
  const toLetter = Math.min(...beside.map((b) => pathLength(findPath(g, template.spawn, b))));
  const sleeper = beside.find((b) => pathLength(findPath(g, template.spawn, b)) === toLetter) ?? beside[0]!;
  const toTree = leg(sleeper, template.tree.drop);
  const back = leg(template.tree.drop, template.spawn);
  const walk = ((toLetter + toTree + back) * B.pathWiggle) / (walkSpeed * B.interiorSpeedFactor);
  const t = I.trip, f = I.flow;
  return t.hopSeconds + t.sinkSeconds + t.fadeSeconds * 2 + t.riseSeconds + f.dropSeconds + f.placeSeconds + f.climbSeconds + walk + B.readLetterSeconds + B.pickGiftSeconds;
}

export interface EstimateInputs {
  level: Level;
  rooms: Record<string, RoomTemplate>;
  interior: InteriorConfig;
  balance: BalanceConfig;
  runSpeed: number;
  walkSpeed: number;
  interactRange: number;
}

/** Best visiting order by brute force (≤ 7 targets). */
export function estimateRoute(i: EstimateInputs): RouteEstimate {
  const { level, balance: B } = i;
  const targets = level.houses.filter((h) => h.target);
  const start: Tile = level.spawns.player;
  // Walk matrix: start → each, each → each (from the approach tile reached).
  const approach = new Map<string, Tile>();
  const first = new Map<string, number>();
  for (const h of targets) {
    const w = walkTo(level, start, h.id, i.interactRange);
    first.set(h.id, w.length);
    approach.set(h.id, w.at ?? start);
  }
  const hop = new Map<string, number>();
  for (const a of targets) for (const b of targets) if (a.id !== b.id) hop.set(`${a.id}>${b.id}`, walkTo(level, approach.get(a.id)!, b.id, i.interactRange).length);
  const interior = new Map<string, number>();
  for (const h of targets) {
    const t = pickTemplate(i.rooms, h.room, `${level.id}:${h.id}`, i.interior.defaultRoom);
    interior.set(h.id, interiorSeconds(t, `${level.id}:${h.id}`, h.easy, i.interior, B, i.walkSpeed) + (h.lock === 'riddle' ? B.riddleSeconds : 0));
  }
  const speed = i.runSpeed * B.exteriorSpeedFactor;
  const walkSec = (tiles: number) => (tiles * B.pathWiggle) / speed + B.waitSecondsPerHouse;
  let best: { order: string[]; secs: number } = { order: [], secs: Infinity };
  const rec = (order: string[], secs: number, left: string[]) => {
    if (secs >= best.secs) return;
    if (left.length === 0) return void (best = { order, secs });
    for (const id of left) {
      const w = order.length === 0 ? first.get(id)! : hop.get(`${order[order.length - 1]}>${id}`)!;
      rec([...order, id], secs + walkSec(w) + interior.get(id)!, left.filter((x) => x !== id));
    }
  };
  rec([], 0, targets.map((h) => h.id));
  const legs = best.order.map((id, k): HouseLeg => {
    const walk = walkSec(k === 0 ? first.get(id)! : hop.get(`${best.order[k - 1]}>${id}`)!);
    return { id, walk, interior: interior.get(id)!, total: walk + interior.get(id)! };
  });
  return { order: best.order, legs, seconds: best.secs, fraction: best.secs / level.dawnSeconds };
}
