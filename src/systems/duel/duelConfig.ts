/** data/duels.json: arena + timing + per-enemy stats and move lists. The Krampus boss (M12) is one more entry. */
import { V, type Json } from '../../data/validate';
import type { SpiritConfig } from './spirit';

export type MoveKind = 'swipe' | 'charge' | 'volley' | 'net' | 'glare' | 'combo' | 'backup';
const KINDS: MoveKind[] = ['swipe', 'charge', 'volley', 'net', 'glare', 'combo', 'backup'];

export interface MoveDef {
  id: string;
  /** Shown floating over the enemy during the windup. */
  name: string;
  kind: MoveKind;
  /** Relative chance of being picked when the distance fits. */
  weight: number;
  minDist: number;
  maxDist: number;
  windup: number;
  active: number;
  /** The punish window. */
  recover: number;
  damage: number;
  /** swipe: reach (m) and arc. */
  reach: number;
  arcDeg: number;
  /** charge / projectiles: speed (m/s). */
  speed: number;
  /** charge: contact radius. */
  hitRadius: number;
  knockback: number;
  /** volley / net */
  count: number;
  fanDeg: number;
  projectileRadius: number;
  range: number;
  /** net: how long Santa is stuck. */
  netSeconds: number;
}

export interface DuelEnemyDef {
  id: string;
  name: string;
  title: string;
  hp: number;
  radius: number;
  walkSpeed: number;
  /** It walks up to this distance of Santa between moves. */
  closeIn: number;
  pauseSeconds: [number, number];
  moves: MoveDef[];
}

export interface ArenaTheme {
  name: string;
  ground: string;
  ring: string;
  lanterns: number;
  lanternColor: string;
  stringLights: boolean;
  villagers: number;
}

export interface DuelsConfig {
  timing: {
    wipeSeconds: number; vsSeconds: number; victorySeconds: number; defeatSeconds: number; escapeAfterSeconds: number; escapeCost: number;
    escapeGraceSeconds: number; escapeStunSeconds: number; winGraceSeconds: number; winWanted: number; netMashSeconds: number;
    /** Flashlight glare screen flash opacity (0–1); `reduceShake` uses a quarter of it. */
    glareFlash: number;
  };
  arena: {
    radius: number; gridSize: number; santaStartDist: number; enemyStartDist: number; viewHeight: number; viewHeightMobile: number; bossViewMul: number;
    hitShake: number; bigHitShake: number; damageNumberSeconds: number;
  };
  arenas: Record<string, ArenaTheme>;
  spirit: SpiritConfig;
  text: Record<'vs' | 'santaName' | 'santaTitle' | 'skip' | 'victory' | 'defeat' | 'escape' | 'blind' | 'stunned' | 'netted' | 'miss' | 'decoy' | 'interrupted' | 'saved' | 'glare', string>;
  enemies: Record<string, DuelEnemyDef>;
}

export function parseDuels(raw: Json, file = 'duels.json'): DuelsConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const nums = <K extends string>(x: Json, p: string, keys: readonly K[], min = 0): Record<K, number> => {
    const so = v.obj(x, p);
    const out = {} as Record<K, number>;
    for (const k of keys) out[k] = v.num(so[k], `${p}.${k}`, min);
    return out;
  };
  const timing = nums(o.timing, 'timing', ['wipeSeconds', 'vsSeconds', 'victorySeconds', 'defeatSeconds', 'escapeAfterSeconds', 'escapeCost', 'escapeGraceSeconds', 'escapeStunSeconds', 'winGraceSeconds', 'winWanted', 'netMashSeconds', 'glareFlash'] as const);
  if (timing.glareFlash > 1) v.fail('timing.glareFlash', 'must be 0–1');
  const arena = nums(o.arena, 'arena', ['radius', 'gridSize', 'santaStartDist', 'enemyStartDist', 'viewHeight', 'viewHeightMobile', 'bossViewMul', 'hitShake', 'bigHitShake', 'damageNumberSeconds'] as const);
  if (arena.gridSize < arena.radius * 2 + 2) v.fail('arena.gridSize', 'must be at least 2 × radius + 2');
  const arenas: Record<string, ArenaTheme> = {};
  for (const [id, a] of Object.entries(v.obj(o.arenas, 'arenas'))) {
    const p = `arenas.${id}`;
    const ao = v.obj(a, p);
    arenas[id] = {
      name: v.str(ao.name, `${p}.name`), ground: v.color(ao.ground, `${p}.ground`), ring: v.color(ao.ring, `${p}.ring`),
      lanterns: v.num(ao.lanterns, `${p}.lanterns`, 0, 24), lanternColor: v.color(ao.lanternColor, `${p}.lanternColor`),
      stringLights: v.bool(ao.stringLights, `${p}.stringLights`), villagers: v.num(ao.villagers, `${p}.villagers`, 0, 30),
    };
  }
  if (!arenas.default) v.fail('arenas.default', 'is required (fallback arena)');
  const tx = v.obj(o.text, 'text');
  const textKeys = ['vs', 'santaName', 'santaTitle', 'skip', 'victory', 'defeat', 'escape', 'blind', 'stunned', 'netted', 'miss', 'decoy', 'interrupted', 'saved', 'glare'] as const;
  const text = {} as DuelsConfig['text'];
  for (const k of textKeys) text[k] = v.str(tx[k], `text.${k}`);
  const enemies: Record<string, DuelEnemyDef> = {};
  for (const [id, e] of Object.entries(v.obj(o.enemies, 'enemies'))) {
    const p = `enemies.${id}`;
    const eo = v.obj(e, p);
    const pause = v.arr(eo.pauseSeconds, `${p}.pauseSeconds`).map((x, i) => v.num(x, `${p}.pauseSeconds[${i}]`, 0));
    if (pause.length !== 2 || pause[0]! > pause[1]!) v.fail(`${p}.pauseSeconds`, 'must be [min, max]');
    const moves = v.arr(eo.moves, `${p}.moves`).map((m, i) => parseMove(v, m, `${p}.moves[${i}]`));
    if (moves.length === 0) v.fail(`${p}.moves`, 'needs at least one move');
    if (!moves.some((m) => m.minDist === 0)) v.fail(`${p}.moves`, 'needs a move usable at point-blank range (minDist 0)');
    enemies[id] = {
      id, name: v.str(eo.name, `${p}.name`), title: v.str(eo.title, `${p}.title`), hp: v.num(eo.hp, `${p}.hp`, 1),
      radius: v.num(eo.radius, `${p}.radius`, 0.1, 1), walkSpeed: v.num(eo.walkSpeed, `${p}.walkSpeed`, 0.1), closeIn: v.num(eo.closeIn, `${p}.closeIn`, 0.3),
      pauseSeconds: [pause[0]!, pause[1]!], moves,
    };
  }
  return { timing, arena, arenas, text, enemies, spirit: parseSpirit(v, o.spirit) };
}

function parseSpirit(v: V, raw: Json): SpiritConfig {
  const o = v.obj(raw, 'spirit');
  const g = v.obj(o.gain, 'spirit.gain'), ds = v.obj(o.dodgeSlow, 'spirit.dodgeSlow'), tx = v.obj(o.text, 'spirit.text');
  const n = (k: string, min = 0, max?: number) => v.num(o[k], `spirit.${k}`, min, max);
  const gain = (k: string) => v.num(g[k], `spirit.gain.${k}`, 0, 1);
  const text = {} as SpiritConfig['text'];
  for (const k of ['perfect', 'shout', 'meter', 'slot', 'hintDesktop', 'hintTouch'] as const) text[k] = v.str(tx[k], `spirit.text.${k}`);
  const cinematicSeconds = n('cinematicSeconds', 0.1);
  return {
    gain: { hit: gain('hit'), perfectDodge: gain('perfectDodge'), hurt: gain('hurt') },
    bossGainMul: n('bossGainMul'), damageFraction: n('damageFraction', 0, 1), bossDamageFraction: n('bossDamageFraction', 0, 1),
    stunSeconds: n('stunSeconds'), knockback: n('knockback'), cinematicSeconds, hitAt: n('hitAt', 0, cinematicSeconds),
    dodgeSlow: { seconds: v.num(ds.seconds, 'spirit.dodgeSlow.seconds', 0), scale: v.num(ds.scale, 'spirit.dodgeSlow.scale', 0.05, 1) },
    hintSeconds: n('hintSeconds'), text,
  };
}

function parseMove(v: V, raw: Json, p: string): MoveDef {
  const m = v.obj(raw, p);
  const kind = v.str(m.kind, `${p}.kind`) as MoveKind;
  if (!KINDS.includes(kind)) v.fail(`${p}.kind`, `must be ${KINDS.join('/')}`);
  const n = (k: string, min = 0, dflt?: number) => (dflt === undefined ? v.num(m[k], `${p}.${k}`, min) : v.optNum(m[k], `${p}.${k}`, dflt, min));
  const need = (k: string) => {
    if (m[k] === undefined) v.fail(`${p}.${k}`, `is required for a ${kind} move`);
  };
  if (kind === 'swipe' || kind === 'glare' || kind === 'combo') ['reach', 'arcDeg'].forEach(need);
  if (kind === 'charge') ['speed', 'hitRadius'].forEach(need);
  if (kind === 'volley' || kind === 'net') ['speed', 'projectileRadius', 'range'].forEach(need);
  if (kind === 'volley') ['count', 'fanDeg'].forEach(need);
  if (kind === 'net') need('netSeconds');
  if (kind === 'backup') ['hitRadius'].forEach(need);
  const minDist = n('minDist'), maxDist = n('maxDist');
  if (maxDist <= minDist) v.fail(`${p}.maxDist`, 'must be above minDist');
  return {
    id: v.str(m.id, `${p}.id`), name: v.str(m.name, `${p}.name`), kind, weight: n('weight', 0.01), minDist, maxDist,
    windup: n('windup', 0.1), active: n('active', 0.02), recover: n('recover', 0.1), damage: n('damage'),
    reach: n('reach', 0, 0), arcDeg: n('arcDeg', 0, 0), speed: n('speed', 0, 0), hitRadius: n('hitRadius', 0, 0), knockback: n('knockback', 0, 0),
    count: n('count', 0, 1), fanDeg: n('fanDeg', 0, 0), projectileRadius: n('projectileRadius', 0, 0.3), range: n('range', 0, 12), netSeconds: n('netSeconds', 0, 0),
  };
}

/** Every duel entry used by an enemy type must exist (checked by a test too). */
export function duelFor(cfg: DuelsConfig, id: string): DuelEnemyDef {
  const d = cfg.enemies[id];
  if (!d) throw new Error(`Unknown duel "${id}" (data/duels.json has ${Object.keys(cfg.enemies).join(', ')})`);
  return d;
}
