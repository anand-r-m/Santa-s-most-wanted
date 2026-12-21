/**
 * Interior room templates (data/rooms/*.json): an ASCII grid (walls, floors, doors) plus named spots
 * (fireplace, tree, bed, kid search point, furniture slots, toy spots, patrol routes). Pure logic.
 * Camera-facing ("front") walls are the outer walls at x = w-1 and z = h-1 (the camera sits at +x +z).
 */
import { V, type Json } from '../data/validate';
import { Grid } from './grid';

export type Tile = [number, number];
export type WallKind = 'back' | 'front' | 'inner';

export interface FurnitureOption {
  /** null = leave the slot empty. */
  model: string | null;
  /** Degrees, added to the slot's rotY. */
  rotY: number;
  /** Height of the top surface (cookies sit there). */
  top: number;
  scale: number;
}

export interface FurnitureSlot {
  id: string;
  tile: Tile;
  size: Tile;
  rotY: number;
  solid: boolean;
  opaque: boolean;
  /** Milk & cookies go on top of this slot. */
  cookies: boolean;
  /** A real point light (lamps). */
  light: boolean;
  /** The kid's letter lies on top of this slot. */
  letter: boolean;
  /** A hiding spot: tiptoe next to it and watchers can't see you. Never empty. */
  hide: boolean;
  options: FurnitureOption[];
}

/** A moonlit window pane on a back wall: wall 'z' = the z=0 wall (`at` = x), 'x' = the x=0 wall (`at` = z). */
export interface RoomWindow {
  wall: 'x' | 'z';
  at: number;
}

export interface Fixture {
  tile: Tile;
  size: Tile;
  rotY: number;
  model: string;
  /** Multiplies the asset's own scale. */
  scale: number;
}

export interface RoomTemplate {
  id: string;
  name: string;
  tiles: string[];
  w: number;
  h: number;
  legend: Record<string, { floor: string; wall: boolean }>;
  floors: Record<string, string>;
  fireplace: Fixture;
  /** Santa lands here; the exit interaction is measured from here too. */
  spawn: Tile;
  tree: Fixture & { drop: Tile };
  bed: Fixture;
  /** Where the parent goes to look when the kid wakes. */
  kidSearch: Tile;
  slots: FurnitureSlot[];
  windows: RoomWindow[];
  /** `always` spots hold a toy every visit (the way to the bed); `count` more are drawn from `spots`. */
  toys: { spots: Tile[]; always: Tile[]; count: [number, number]; models: string[] };
  patrols: Tile[][];
  /** Optional apartment hazards (R2). */
  cats: Tile[];
  speakers: Tile[];
  /** Optional Kerala interior: sleeping grandfather in easy chair + plum cake heal pickup. */
  grandpa?: Tile;
  plumCake: boolean;
}

export function parseRoom(raw: Json, file = 'room'): RoomTemplate {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const tiles = v.arr(o.tiles, 'tiles').map((r, i) => v.str(r, `tiles[${i}]`));
  if (tiles.length < 3) v.fail('tiles', 'needs at least 3 rows');
  const w = tiles[0]!.length, h = tiles.length;
  tiles.forEach((r, i) => r.length !== w && v.fail(`tiles[${i}]`, `has length ${r.length}, expected ${w}`));
  const floors: Record<string, string> = {};
  for (const [k, c] of Object.entries(v.obj(o.floors, 'floors'))) floors[k] = v.color(c, `floors.${k}`);
  const legend: RoomTemplate['legend'] = {};
  for (const [ch, e] of Object.entries(v.obj(o.legend, 'legend'))) {
    if (ch.length !== 1) v.fail(`legend.${ch}`, 'keys must be single characters');
    const eo = v.obj(e, `legend.${ch}`);
    const floor = v.str(eo.floor, `legend.${ch}.floor`);
    if (!floors[floor]) v.fail(`legend.${ch}.floor`, `unknown floor "${floor}"`);
    legend[ch] = { floor, wall: v.optBool(eo.wall, `legend.${ch}.wall`, false) };
  }
  tiles.forEach((r, z) => [...r].forEach((ch, x) => !legend[ch] && v.fail(`tiles[${z}][${x}]`, `"${ch}" is not in the legend`)));
  const tile = (val: Json, p: string): Tile => {
    const t = v.vec2(val, p);
    if (!Number.isInteger(t[0]) || !Number.isInteger(t[1]) || t[0] < 0 || t[1] < 0 || t[0] >= w || t[1] >= h) v.fail(p, `tile [${t}] is outside the ${w}×${h} room`);
    return t;
  };
  const size = (val: Json, p: string, at: Tile): Tile => {
    const s = val === undefined ? ([1, 1] as Tile) : v.vec2(val, p);
    if (s[0] < 1 || s[1] < 1 || at[0] + s[0] > w || at[1] + s[1] > h) v.fail(p, 'footprint leaves the room');
    return s;
  };
  const fixture = (val: Json, p: string): Fixture => {
    const fo = v.obj(val, p);
    const t = tile(fo.tile, `${p}.tile`);
    return { tile: t, size: size(fo.size, `${p}.size`, t), rotY: v.optNum(fo.rotY, `${p}.rotY`, 0), model: v.str(fo.model, `${p}.model`), scale: v.optNum(fo.scale, `${p}.scale`, 1, 0.01) };
  };
  const slots: FurnitureSlot[] = v.arr(o.slots ?? [], 'slots').map((sr, i) => {
    const p = `slots[${i}]`;
    const so = v.obj(sr, p);
    const t = tile(so.tile, `${p}.tile`);
    const options = v.arr(so.options, `${p}.options`).map((or, j): FurnitureOption => {
      const q = `${p}.options[${j}]`;
      if (or === null) return { model: null, rotY: 0, top: 0, scale: 1 };
      if (typeof or === 'string') return { model: or, rotY: 0, top: 0, scale: 1 };
      const oo = v.obj(or, q);
      return { model: v.str(oo.model, `${q}.model`), rotY: v.optNum(oo.rotY, `${q}.rotY`, 0), top: v.optNum(oo.top, `${q}.top`, 0, 0), scale: v.optNum(oo.scale, `${q}.scale`, 1, 0.01) };
    });
    if (options.length === 0) v.fail(`${p}.options`, 'needs at least one option');
    const slot: FurnitureSlot = {
      id: v.str(so.id, `${p}.id`), tile: t, size: size(so.size, `${p}.size`, t), rotY: v.optNum(so.rotY, `${p}.rotY`, 0),
      solid: v.optBool(so.solid, `${p}.solid`, true), opaque: v.optBool(so.opaque, `${p}.opaque`, false),
      cookies: v.optBool(so.cookies, `${p}.cookies`, false), light: v.optBool(so.light, `${p}.light`, false),
      letter: v.optBool(so.letter, `${p}.letter`, false), hide: v.optBool(so.hide, `${p}.hide`, false), options,
    };
    for (const k of ['cookies', 'letter', 'hide'] as const) {
      if (slot[k] && options.some((op) => op.model === null)) v.fail(`${p}.options`, `a ${k} slot cannot have an empty option`);
    }
    return slot;
  });
  if (slots.filter((s) => s.cookies).length > 1) v.fail('slots', 'at most one slot can hold the cookies');
  if (slots.filter((s) => s.letter).length !== 1) v.fail('slots', "exactly one slot must hold the kid's letter (letter: true)");
  const windows = v.arr(o.windows ?? [], 'windows').map((wr, i): RoomWindow => {
    const wo = v.obj(wr, `windows[${i}]`);
    const wall = v.str(wo.wall, `windows[${i}].wall`);
    if (wall !== 'x' && wall !== 'z') v.fail(`windows[${i}].wall`, 'must be "x" or "z"');
    return { wall: wall as 'x' | 'z', at: v.num(wo.at, `windows[${i}].at`, 1, (wall === 'z' ? w : h) - 1) };
  });
  const tr = v.obj(o.toys, 'toys');
  const count = v.vec2(tr.count, 'toys.count');
  const spots = v.arr(tr.spots, 'toys.spots').map((t, i) => tile(t, `toys.spots[${i}]`));
  const always = v.arr(tr.always ?? [], 'toys.always').map((t, i) => tile(t, `toys.always[${i}]`));
  if (count[0] < 0 || count[1] < count[0] || count[1] > spots.length) v.fail('toys.count', `must be [min, max] with 0 ≤ min ≤ max ≤ ${spots.length} spots`);
  const patrols = v.arr(o.patrols, 'patrols').map((r, i) => v.arr(r, `patrols[${i}]`).map((t, j) => tile(t, `patrols[${i}][${j}]`)));
  if (patrols.length === 0 || patrols.some((r) => r.length < 2)) v.fail('patrols', 'needs at least one route of 2+ points');
  const tree = fixture(o.tree, 'tree');
  const cats = v.arr(o.cats ?? [], 'cats').map((t, i) => tile(t, `cats[${i}]`));
  const speakers = v.arr(o.speakers ?? [], 'speakers').map((t, i) => tile(t, `speakers[${i}]`));
  const grandpa = o.grandpa === undefined ? undefined : tile(o.grandpa, 'grandpa');
  const plumCake = v.optBool(o.plumCake, 'plumCake', false);
  const room: RoomTemplate = {
    id: v.str(o.id, 'id'), name: v.str(o.name, 'name'), tiles, w, h, legend, floors,
    fireplace: fixture(o.fireplace, 'fireplace'),
    spawn: tile(o.spawn, 'spawn'),
    tree: { ...tree, drop: tile(v.obj(o.tree, 'tree').drop, 'tree.drop') },
    bed: fixture(o.bed, 'bed'),
    kidSearch: tile(o.kidSearch, 'kidSearch'),
    slots, windows,
    toys: { spots, always, count: [count[0], count[1]], models: v.arr(tr.models, 'toys.models').map((m, i) => v.str(m, `toys.models[${i}]`)) },
    patrols,
    cats,
    speakers,
    grandpa,
    plumCake,
  };
  if (room.toys.models.length === 0) v.fail('toys.models', 'needs at least one model');
  // Every point an actor stands on must be walkable even with every furniture slot filled.
  const g = roomGrid(room, () => true);
  const walk = (t: Tile, p: string) => g.isSolid(t[0], t[1]) && v.fail(p, `tile [${t}] is blocked (wall, fixture or furniture slot)`);
  walk(room.spawn, 'spawn');
  walk(room.tree.drop, 'tree.drop');
  walk(room.kidSearch, 'kidSearch');
  spots.forEach((t, i) => walk(t, `toys.spots[${i}]`));
  always.forEach((t, i) => walk(t, `toys.always[${i}]`));
  patrols.forEach((r, i) => r.forEach((t, j) => walk(t, `patrols[${i}][${j}]`)));
  return room;
}

export function wallKind(room: Pick<RoomTemplate, 'w' | 'h'>, x: number, z: number): WallKind {
  if (x === room.w - 1 || z === room.h - 1) return 'front';
  if (x === 0 || z === 0) return 'back';
  return 'inner';
}

/**
 * Collision/sight grid. `filled(slot)` says whether a slot has furniture in this plan.
 * Walls, the fireplace and the tree block sight; the bed and most furniture are low (see-over).
 */
export function roomGrid(room: RoomTemplate, filled: (slot: FurnitureSlot) => boolean): Grid {
  const g = new Grid(room.w, room.h);
  room.tiles.forEach((row, z) => {
    for (let x = 0; x < room.w; x++) {
      const e = room.legend[row[x]!]!;
      g.setFloor(x, z, e.floor);
      if (e.wall) {
        g.setSolid(x, z);
        g.setOpaque(x, z);
      }
    }
  });
  const block = (f: { tile: Tile; size: Tile }, opaque: boolean) => {
    g.fillSolid(f.tile[0], f.tile[1], f.size[0], f.size[1]);
    if (opaque) g.fillOpaque(f.tile[0], f.tile[1], f.size[0], f.size[1]);
  };
  block(room.fireplace, true);
  block(room.tree, true);
  block(room.bed, false);
  for (const s of room.slots) if (s.solid && filled(s)) block(s, s.opaque);
  return g;
}

/** World-space centre of a footprint. */
export function footprintCentre(f: { tile: Tile; size: Tile }): { x: number; z: number } {
  return { x: f.tile[0] + f.size[0] / 2, z: f.tile[1] + f.size[1] / 2 };
}
