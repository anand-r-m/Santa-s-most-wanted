import { V, type Json } from '../../data/validate';
import type { AwarenessConfig, HearingConfig, SenseMods, VisionConfig } from '../../world/detection';

/** What happens when this enemy spots Santa. */
export type EnemyKind = 'chaser' | 'streamer' | 'trap';
/** How it moves when calm. `responder` = hidden until a trap dispatches it. */
export type EnemyMoves = 'patrol' | 'wander' | 'static' | 'responder';

export interface BrainTiming {
  /** Awareness at which a calm enemy turns to look ("?"). */
  suspiciousAt: number;
  suspiciousSeconds: number;
  /** Peak awareness during suspicion that makes it walk over and search (else it shrugs). */
  investigateAt: number;
  /** Pause at each patrol / wander point. */
  waitSeconds: number;
  /** Chase / film: how long out of sight before giving up. */
  loseSightSeconds: number;
  /** Look-around time at the last known position. */
  searchSeconds: number;
  scanDeg: number;
  scanHz: number;
}

/** Telegraphed lunge (handcuff grab) of a chaser that fights instead of arresting on touch. */
export interface AttackConfig {
  /** Starts the windup when Santa is this close (and visible) while chasing. */
  triggerRange: number;
  windupSeconds: number;
  dashSpeed: number;
  dashSeconds: number;
  /** Standing still after the dash (the punish window). */
  recoverSeconds: number;
  cooldownSeconds: number;
  hitRadius: number;
  damage: number;
  knockback: number;
  /** Ground marker width (m). */
  markerWidth: number;
}

export interface WrapConfig { model: string; scale: number; wiggleHz: number; wiggleDeg: number; mmphEverySeconds: number; popSeconds: number }

export interface EnemyType {
  id: string;
  kind: EnemyKind;
  moves: EnemyMoves;
  model: string;
  modelScale: number;
  radius: number;
  markHeight: number;
  speed: { patrol: number; search: number; chase: number };
  turnRate: number;
  vision: VisionConfig;
  awareness: AwarenessConfig;
  hearing: HearingConfig;
  /** Sense multipliers while searching / chasing. */
  alertMods: SenseMods;
  timing: BrainTiming;
  repathSeconds: number;
  wantedOnSpot: number;
  /** Touching Santa while chasing arrests him (parents, camera dad). Tax agents attack with `attack` instead. */
  arrests: boolean;
  /** Hit points. 0 = Santa never hurts it (kids, parents, camera traps). */
  hp: number;
  attack: AttackConfig | null;
  hurtFlashSeconds: number;
  wanderRadius: number;
  filmWantedPerSecond: number;
  rearmSeconds: number;
  responder?: string;
}

export interface EnemiesConfig {
  detectionHz: number;
  catchRadius: number;
  bustSeconds: number;
  playerNoise: { dashRadius: number };
  wanted: { max: number; decayDelaySeconds: number; decayPerSecond: number; spotCooldownSeconds: number; spawnMinDistance: number };
  cone: {
    segments: number; backSegments: number; y: number; fillOpacity: number; edgeOpacity: number; edgeWidth: number;
    idleColor: string; buildColor: string; spottedColor: string; pulseHz: number;
  };
  flash: { seconds: number; size: number; color: string };
  text: { suspicious: string; alert: string; live: string; spotted: string; busted: string; noPhone: string; lens: string };
  wrap: WrapConfig;
  types: Record<string, EnemyType>;
}

const KINDS: EnemyKind[] = ['chaser', 'streamer', 'trap'];
const MOVES: EnemyMoves[] = ['patrol', 'wander', 'static', 'responder'];

export function parseEnemies(raw: Json, file = 'enemies.json'): EnemiesConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const nums = <K extends string>(x: Json, p: string, keys: readonly K[], min = 0): Record<K, number> => {
    const so = v.obj(x, p);
    const out = {} as Record<K, number>;
    for (const k of keys) out[k] = v.num(so[k], `${p}.${k}`, min);
    return out;
  };
  const strs = <K extends string>(x: Json, p: string, keys: readonly K[]): Record<K, string> => {
    const so = v.obj(x, p);
    const out = {} as Record<K, string>;
    for (const k of keys) out[k] = v.str(so[k], `${p}.${k}`);
    return out;
  };
  const types: Record<string, EnemyType> = {};
  for (const [id, tr] of Object.entries(v.obj(o.types, 'types'))) {
    const p = `types.${id}`;
    const t = v.obj(tr, p);
    const kind = v.str(t.kind, `${p}.kind`) as EnemyKind;
    if (!KINDS.includes(kind)) v.fail(`${p}.kind`, `must be ${KINDS.join('/')}`);
    const moves = v.str(t.moves, `${p}.moves`) as EnemyMoves;
    if (!MOVES.includes(moves)) v.fail(`${p}.moves`, `must be ${MOVES.join('/')}`);
    const aw = nums(t.awareness, `${p}.awareness`, ['buildPerSecond', 'decayPerSecond', 'edgeFactor', 'farFactor', 'nearFactor', 'releaseAt', 'noiseBump'] as const);
    if (aw.releaseAt >= 1) v.fail(`${p}.awareness.releaseAt`, 'must be < 1');
    types[id] = {
      id,
      kind,
      moves,
      model: v.str(t.model, `${p}.model`),
      modelScale: v.optNum(t.modelScale, `${p}.modelScale`, 1, 0.01),
      radius: v.num(t.radius, `${p}.radius`, 0.05, 0.49),
      markHeight: v.num(t.markHeight, `${p}.markHeight`, 0),
      speed: nums(t.speed, `${p}.speed`, ['patrol', 'search', 'chase'] as const),
      turnRate: v.num(t.turnRate, `${p}.turnRate`, 0),
      vision: nums(t.vision, `${p}.vision`, ['range', 'angleDeg', 'nearRadius'] as const),
      awareness: aw,
      hearing: nums(t.hearing, `${p}.hearing`, ['radius'] as const),
      alertMods: nums(t.alertMods, `${p}.alertMods`, ['range', 'angle', 'build'] as const),
      timing: nums(t.timing, `${p}.timing`, ['suspiciousAt', 'suspiciousSeconds', 'investigateAt', 'waitSeconds', 'loseSightSeconds', 'searchSeconds', 'scanDeg', 'scanHz'] as const),
      repathSeconds: v.num(t.repathSeconds, `${p}.repathSeconds`, 0.05),
      wantedOnSpot: v.num(t.wantedOnSpot, `${p}.wantedOnSpot`, 0, 5),
      arrests: v.bool(t.arrests, `${p}.arrests`),
      hp: v.optNum(t.hp, `${p}.hp`, 0, 0),
      attack: t.attack === undefined ? null : parseAttack(v, t.attack, `${p}.attack`),
      hurtFlashSeconds: v.optNum(t.hurtFlashSeconds, `${p}.hurtFlashSeconds`, 0.15, 0),
      wanderRadius: v.optNum(t.wanderRadius, `${p}.wanderRadius`, 3, 0),
      filmWantedPerSecond: v.optNum(t.filmWantedPerSecond, `${p}.filmWantedPerSecond`, 0, 0),
      rearmSeconds: v.optNum(t.rearmSeconds, `${p}.rearmSeconds`, 10, 0),
      responder: v.optStr(t.responder, `${p}.responder`),
    };
  }
  for (const t of Object.values(types)) {
    if (t.responder && !types[t.responder]) v.fail(`types.${t.id}.responder`, `unknown type "${t.responder}"`);
  }
  const w = v.obj(o.wrap, 'wrap');
  const c = v.obj(o.cone, 'cone');
  const f = v.obj(o.flash, 'flash');
  return {
    detectionHz: v.num(o.detectionHz, 'detectionHz', 1, 60),
    catchRadius: v.num(o.catchRadius, 'catchRadius', 0.1),
    bustSeconds: v.num(o.bustSeconds, 'bustSeconds', 0),
    playerNoise: nums(o.playerNoise, 'playerNoise', ['dashRadius'] as const),
    wanted: nums(o.wanted, 'wanted', ['max', 'decayDelaySeconds', 'decayPerSecond', 'spotCooldownSeconds', 'spawnMinDistance'] as const),
    cone: {
      ...nums(c, 'cone', ['segments', 'backSegments', 'y', 'fillOpacity', 'edgeOpacity', 'edgeWidth', 'pulseHz'] as const),
      idleColor: v.color(c.idleColor, 'cone.idleColor'),
      buildColor: v.color(c.buildColor, 'cone.buildColor'),
      spottedColor: v.color(c.spottedColor, 'cone.spottedColor'),
    },
    flash: { seconds: v.num(f.seconds, 'flash.seconds', 0.01), size: v.num(f.size, 'flash.size', 0), color: v.color(f.color, 'flash.color') },
    text: strs(o.text, 'text', ['suspicious', 'alert', 'live', 'spotted', 'busted', 'noPhone', 'lens'] as const),
    wrap: { model: v.str(w.model, 'wrap.model'), ...nums(w, 'wrap', ['scale', 'wiggleHz', 'wiggleDeg', 'mmphEverySeconds', 'popSeconds'] as const, 0) },
    types,
  };
}

function parseAttack(v: V, raw: Json, p: string): AttackConfig {
  const a = v.obj(raw, p);
  const n = (k: keyof AttackConfig, min = 0) => v.num(a[k], `${p}.${k}`, min);
  return {
    triggerRange: n('triggerRange', 0.1), windupSeconds: n('windupSeconds', 0.05), dashSpeed: n('dashSpeed', 0.1),
    dashSeconds: n('dashSeconds', 0.05), recoverSeconds: n('recoverSeconds'), cooldownSeconds: n('cooldownSeconds'),
    hitRadius: n('hitRadius', 0.1), damage: n('damage'), knockback: n('knockback'), markerWidth: n('markerWidth', 0.1),
  };
}
