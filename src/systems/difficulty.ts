/**
 * data/difficulty.json: Easy / Normal / Hard as lists of modifier effects, plus the pure functions that apply those
 * modifiers to whole configs (enemies, duel opponents, searchlights). Nothing else in the game asks which difficulty is on.
 */
import { V, type Json } from '../data/validate';
import { parseEffects, type Effect, type Modifiers } from './modifiers';
import type { EnemiesConfig } from '../entities/enemies/enemyConfig';
import type { DuelEnemyDef } from './duel/duelConfig';
import type { WatcherConfig } from '../world/detection';
import difficultyJson from '../data/difficulty.json';

export const DIFFICULTY_IDS = ['easy', 'normal', 'hard'] as const;
export type DifficultyId = (typeof DIFFICULTY_IDS)[number];
export const isDifficulty = (x: unknown): x is DifficultyId => (DIFFICULTY_IDS as readonly unknown[]).includes(x);

export interface DifficultyLevel { id: DifficultyId; name: string; icon: string; desc: string; effects: Effect[] }
export interface DifficultyFile {
  default: DifficultyId;
  text: Record<'title' | 'hint' | 'start' | 'setting' | 'settingHint', string>;
  levels: DifficultyLevel[];
}

export function parseDifficulty(raw: Json, file = 'difficulty.json'): DifficultyFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const id = (x: Json, p: string): DifficultyId => {
    const s = v.str(x, p);
    if (!isDifficulty(s)) v.fail(p, `must be one of ${DIFFICULTY_IDS.join(', ')}`);
    return s as DifficultyId;
  };
  const t = v.obj(o.text, 'text');
  const levels = v.arr(o.levels, 'levels').map((l, i): DifficultyLevel => {
    const p = `levels[${i}]`;
    const lo = v.obj(l, p);
    return { id: id(lo.id, `${p}.id`), name: v.str(lo.name, `${p}.name`), icon: v.str(lo.icon, `${p}.icon`), desc: v.str(lo.desc, `${p}.desc`), effects: parseEffects(v, lo.effects, `${p}.effects`) };
  });
  if (levels.map((l) => l.id).join() !== DIFFICULTY_IDS.join()) v.fail('levels', `must be exactly ${DIFFICULTY_IDS.join(', ')} in that order`);
  const text = Object.fromEntries((['title', 'hint', 'start', 'setting', 'settingHint'] as const).map((k) => [k, v.str(t[k], `text.${k}`)])) as DifficultyFile['text'];
  return { default: id(o.default, 'default'), text, levels };
}

export const DIFFICULTY = parseDifficulty(difficultyJson);

export const difficultyEffects = (id: DifficultyId): Effect[] => DIFFICULTY.levels.find((l) => l.id === id)?.effects ?? [];

/** Vision + awareness of any watcher. `extra` = a further range multiplier (the parent's own stat). */
export function tuneWatcher<T extends Pick<WatcherConfig, 'vision' | 'awareness'>>(c: T, mods: Modifiers, extra = 1): T {
  const r = mods.get('vision.range', 1) * extra;
  return {
    ...c,
    vision: { range: c.vision.range * r, angleDeg: c.vision.angleDeg * mods.get('vision.angle', 1), nearRadius: c.vision.nearRadius * r },
    awareness: { ...c.awareness, buildPerSecond: mods.get('awareness.build', c.awareness.buildPerSecond), decayPerSecond: mods.get('awareness.decay', c.awareness.decayPerSecond) },
  };
}

function tuneParent(t: EnemiesConfig['types'][string], mods: Modifiers, extra: number) {
  const w = tuneWatcher(t, mods, extra);
  return { ...w, awareness: { ...w.awareness, buildPerSecond: t.awareness.buildPerSecond * mods.get('parent.build', 1) } };
}

/** enemies.json with the current modifiers applied. The parent's sight, chase and noticing speed have their own stats. */
export function tuneEnemies(cfg: EnemiesConfig, mods: Modifiers): EnemiesConfig {
  const calm = mods.get('enemy.patrol', 1), chase = mods.get('enemy.chase', 1), parentChase = mods.get('parent.chase', 1);
  const parentExtra = mods.get('parent.vision', 1) / mods.get('vision.range', 1);
  const types = Object.fromEntries(Object.entries(cfg.types).map(([id, t]) => [id, {
    ...(id === 'parent' ? tuneParent(t, mods, parentExtra) : tuneWatcher(t, mods)),
    speed: { patrol: t.speed.patrol * calm, search: t.speed.search * calm, chase: t.speed.chase * (id === 'parent' ? parentChase : chase) },
  }]));
  return { ...cfg, types, wanted: { ...cfg.wanted, decayPerSecond: mods.get('wanted.decay', cfg.wanted.decayPerSecond) } };
}

/** One duel opponent with the current modifiers: HP, damage (a hit always costs at least 1 cookie) and telegraph length. */
export function tuneDuel(def: DuelEnemyDef, mods: Modifiers): DuelEnemyDef {
  return {
    ...def,
    hp: Math.max(1, mods.getInt('duel.enemyHp', def.hp)),
    moves: def.moves.map((m) => ({ ...m, windup: mods.get('duel.windup', m.windup), damage: m.damage > 0 ? Math.max(1, mods.getInt('duel.enemyDamage', m.damage)) : 0 })),
  };
}
