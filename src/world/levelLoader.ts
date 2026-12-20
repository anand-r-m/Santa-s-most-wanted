import { V, type Json } from '../data/validate';
import { Grid } from './grid';

export interface LegendEntry {
  floor: string;
  solid: boolean;
  /** Blocks line of sight. Default = solid (set false for fences, lamps). */
  opaque: boolean;
  /** Model placed on this tile (instanced if repeated). */
  model?: string;
  rotY: number;
  /** Random yaw/scale variation so repeated trees don't look stamped. */
  jitter: boolean;
}

export interface FloorDef {
  color: string;
  /** Height offset (paths sit a touch lower than snow). */
  y: number;
}

export type LockKind = 'riddle' | 'trap' | 'none';

export interface HouseDef {
  id: string;
  /** Prebuilt model id (empty when the house is a kit `cottage`). */
  model: string;
  /** A variant of data/cottages.json: the house is built from cabin-kit pieces. */
  cottage?: string;
  tile: [number, number];
  size: [number, number];
  rotY: number;
  target: boolean;
  /** Chimney position relative to the house tile origin. */
  chimney: [number, number];
  lock: LockKind;
  room?: string;
  /** Tutorial-easy interior (gentler parent and wake meter, see interior.json `easy`). */
  easy: boolean;
  /** Add glowing window panes (default true). */
  windows: boolean;
}

export interface PropDef {
  model: string;
  tile: [number, number];
  rotY: number;
  solid: boolean;
  /** Blocks line of sight (default false: props are small). */
  opaque: boolean;
  scale: number;
  /** Footprint in tiles (the model is centred on it; solid / opaque fill all of it). */
  size: [number, number];
}

export interface EnemySpawn {
  type: string;
  tile: [number, number];
  patrol: [number, number][];
  /** Initial yaw in degrees (0 = +z / screen-down-right, 90 = +x). Static watchers keep it. */
  facing: number;
  /** Camera trap: the house its responder lives in, and the tile he steps out on. */
  house?: string;
  door?: [number, number];
}

export interface WantedSpawnRow {
  level: number;
  type: string;
  count: number;
}

/** Extra chasers that arrive from the map edges when the Wanted level rises. */
export interface WantedSpawns {
  points: [number, number][];
  table: WantedSpawnRow[];
  maxExtra: number;
}

export interface Level {
  id: string;
  name: string;
  lighting: string;
  dawnSeconds: number;
  legend: Record<string, LegendEntry>;
  floors: Record<string, FloorDef>;
  tiles: string[];
  houses: HouseDef[];
  props: PropDef[];
  spawns: { player: [number, number]; enemies: EnemySpawn[] };
  wanted: WantedSpawns;
  /** Chimney model id per lock kind (target houses). */
  chimneyModels?: Partial<Record<LockKind, string>>;
  windowColor: string;
  windowIntensity: number;
  grid: Grid;
}

const LOCKS: LockKind[] = ['riddle', 'trap', 'none'];

/** Parse + validate a level JSON and build its collision grid. Throws DataError with a path on bad data. */
export function loadLevel(raw: Json, file = 'level'): Level {
  const v: V = new V(file);
  const o = v.obj(raw, '$');
  const tiles = v.arr(o.tiles, 'tiles').map((r, i) => v.str(r, `tiles[${i}]`));
  if (tiles.length === 0) v.fail('tiles', 'must have at least one row');
  const w = tiles[0]!.length;
  tiles.forEach((r, i) => {
    if (r.length !== w) v.fail(`tiles[${i}]`, `has length ${r.length}, expected ${w} (all rows must be equal)`);
  });
  const h = tiles.length;

  const floors: Record<string, FloorDef> = {};
  for (const [k, f] of Object.entries(v.obj(o.floors, 'floors'))) {
    const fo = v.obj(f, `floors.${k}`);
    floors[k] = { color: v.color(fo.color, `floors.${k}.color`), y: v.optNum(fo.y, `floors.${k}.y`, 0) };
  }
  const legend: Record<string, LegendEntry> = {};
  for (const [ch, e] of Object.entries(v.obj(o.legend, 'legend'))) {
    if (ch.length !== 1) v.fail(`legend.${ch}`, 'keys must be single characters');
    const eo = v.obj(e, `legend.${ch}`);
    const floor = v.str(eo.floor ?? Object.keys(floors)[0], `legend.${ch}.floor`);
    if (!floors[floor]) v.fail(`legend.${ch}.floor`, `unknown floor "${floor}"`);
    legend[ch] = {
      floor,
      solid: v.optBool(eo.solid, `legend.${ch}.solid`, false),
      opaque: v.optBool(eo.opaque ?? eo.solid, `legend.${ch}.opaque`, false),
      model: v.optStr(eo.model, `legend.${ch}.model`),
      rotY: v.optNum(eo.rotY, `legend.${ch}.rotY`, 0),
      jitter: v.optBool(eo.jitter, `legend.${ch}.jitter`, false),
    };
  }

  const grid = new Grid(w, h);
  tiles.forEach((row, z) => {
    for (let x = 0; x < w; x++) {
      const ch = row[x]!;
      const e = legend[ch];
      if (!e) v.fail(`tiles[${z}][${x}]`, `character "${ch}" is not in the legend`);
      grid.setFloor(x, z, e.floor);
      if (e.solid) grid.setSolid(x, z);
      if (e.opaque) grid.setOpaque(x, z);
    }
  });

  const tile = (val: Json, p: string): [number, number] => {
    const t = v.vec2(val, p);
    if (!Number.isInteger(t[0]) || !Number.isInteger(t[1]) || !grid.inBounds(t[0], t[1])) v.fail(p, `tile [${t}] is outside the ${w}×${h} map`);
    return t;
  };

  const houses: HouseDef[] = v.arr(o.houses ?? [], 'houses').map((hr, i) => {
    const p = `houses[${i}]`;
    const ho = v.obj(hr, p);
    const t = tile(ho.tile, `${p}.tile`);
    const size = v.vec2(ho.size, `${p}.size`);
    if (!grid.inBounds(t[0] + size[0] - 1, t[1] + size[1] - 1)) v.fail(`${p}.size`, 'house footprint leaves the map');
    const lock = v.str(ho.lock ?? 'none', `${p}.lock`) as LockKind;
    if (!LOCKS.includes(lock)) v.fail(`${p}.lock`, `must be ${LOCKS.join('/')}`);
    const house: HouseDef = {
      id: v.str(ho.id, `${p}.id`),
      model: ho.cottage === undefined ? v.str(ho.model, `${p}.model`) : v.optStr(ho.model, `${p}.model`) ?? '',
      cottage: v.optStr(ho.cottage, `${p}.cottage`),
      tile: t,
      size,
      rotY: v.optNum(ho.rotY, `${p}.rotY`, 0),
      target: v.optBool(ho.target, `${p}.target`, false),
      chimney: ho.chimney === undefined ? [0, 0] : v.vec2(ho.chimney, `${p}.chimney`),
      lock,
      room: v.optStr(ho.room, `${p}.room`),
      easy: v.optBool(ho.easy, `${p}.easy`, false),
      windows: v.optBool(ho.windows, `${p}.windows`, true),
    };
    grid.fillSolid(t[0], t[1], size[0], size[1]);
    grid.fillOpaque(t[0], t[1], size[0], size[1]);
    return house;
  });
  const ids = new Set<string>();
  for (const hs of houses) {
    if (ids.has(hs.id)) v.fail('houses', `duplicate house id "${hs.id}"`);
    ids.add(hs.id);
  }

  const props: PropDef[] = v.arr(o.props ?? [], 'props').map((pr, i) => {
    const p = `props[${i}]`;
    const po = v.obj(pr, p);
    const prop: PropDef = {
      model: v.str(po.model, `${p}.model`),
      tile: tile(po.tile, `${p}.tile`),
      rotY: v.optNum(po.rotY, `${p}.rotY`, 0),
      solid: v.optBool(po.solid, `${p}.solid`, false),
      opaque: v.optBool(po.opaque, `${p}.opaque`, false),
      scale: v.optNum(po.scale, `${p}.scale`, 1, 0),
      size: po.size === undefined ? [1, 1] : v.vec2(po.size, `${p}.size`),
    };
    const t0 = prop.tile;
    if (!grid.inBounds(t0[0] + prop.size[0] - 1, t0[1] + prop.size[1] - 1)) v.fail(`${p}.size`, 'prop footprint leaves the map');
    if (prop.solid) grid.fillSolid(t0[0], t0[1], prop.size[0], prop.size[1]);
    if (prop.opaque) grid.fillOpaque(t0[0], t0[1], prop.size[0], prop.size[1]);
    return prop;
  });

  const so = v.obj(o.spawns, 'spawns');
  const player = tile(so.player, 'spawns.player');
  if (grid.isSolid(player[0], player[1])) v.fail('spawns.player', `player spawns inside a solid tile [${player}]`);
  const enemies: EnemySpawn[] = v.arr(so.enemies ?? [], 'spawns.enemies').map((er, i) => {
    const p = `spawns.enemies[${i}]`;
    const eo = v.obj(er, p);
    const walkable = (val: Json, q: string): [number, number] => {
      const t = tile(val, q);
      if (grid.isSolid(t[0], t[1])) v.fail(q, `tile [${t}] is solid (enemies must stand on walkable tiles)`);
      return t;
    };
    const house = v.optStr(eo.house, `${p}.house`);
    if (house !== undefined && !houses.some((hs) => hs.id === house)) v.fail(`${p}.house`, `unknown house "${house}"`);
    return {
      type: v.str(eo.type, `${p}.type`),
      tile: walkable(eo.tile, `${p}.tile`),
      patrol: v.arr(eo.patrol ?? [], `${p}.patrol`).map((pt, j) => walkable(pt, `${p}.patrol[${j}]`)),
      facing: v.optNum(eo.facing, `${p}.facing`, 0),
      house,
      door: eo.door === undefined ? undefined : walkable(eo.door, `${p}.door`),
    };
  });

  const wo = v.obj(o.wanted ?? {}, 'wanted');
  const wanted: WantedSpawns = {
    points: v.arr(wo.spawnPoints ?? [], 'wanted.spawnPoints').map((pt, j) => {
      const t = tile(pt, `wanted.spawnPoints[${j}]`);
      if (grid.isSolid(t[0], t[1])) v.fail(`wanted.spawnPoints[${j}]`, `tile [${t}] is solid`);
      return t;
    }),
    table: v.arr(wo.table ?? [], 'wanted.table').map((r, j) => {
      const ro = v.obj(r, `wanted.table[${j}]`);
      return {
        level: v.num(ro.level, `wanted.table[${j}].level`, 1, 5),
        type: v.str(ro.type, `wanted.table[${j}].type`),
        count: v.num(ro.count, `wanted.table[${j}].count`, 0, 10),
      };
    }),
    maxExtra: v.optNum(wo.maxExtra, 'wanted.maxExtra', 4, 0, 20),
  };
  if (wanted.table.length > 0 && wanted.points.length === 0) v.fail('wanted.spawnPoints', 'needs at least one point when wanted.table is set');

  let chimneyModels: Level['chimneyModels'];
  if (o.chimneyModels !== undefined) {
    chimneyModels = {};
    for (const [k, m] of Object.entries(v.obj(o.chimneyModels, 'chimneyModels'))) {
      if (!LOCKS.includes(k as LockKind)) v.fail(`chimneyModels.${k}`, `must be ${LOCKS.join('/')}`);
      chimneyModels[k as LockKind] = v.str(m, `chimneyModels.${k}`);
    }
  }

  return {
    id: v.str(o.id, 'id'),
    chimneyModels,
    windowColor: o.windowColor === undefined ? '#FFB547' : v.color(o.windowColor, 'windowColor'),
    windowIntensity: v.optNum(o.windowIntensity, 'windowIntensity', 1.6, 0),
    name: v.str(o.name, 'name'),
    lighting: v.str(o.lighting, 'lighting'),
    dawnSeconds: v.num(o.dawnSeconds, 'dawnSeconds', 1),
    legend,
    floors,
    tiles,
    houses,
    props,
    spawns: { player, enemies },
    wanted,
    grid,
  };
}
