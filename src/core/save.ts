/** localStorage persistence: settings + progression. Versioned; older versions are migrated, corrupt data falls back to a fresh save. */
import { isDifficulty } from '../systems/difficulty';
import type { Settings } from './settings';
import { RATING_ORDER, type RatingId } from '../systems/rating';

export const SAVE_KEY = 'smw.save';
/** An unreadable save is kept here before a fresh one replaces it. */
export const BACKUP_KEY = 'smw.save.bak';
export const SAVE_VERSION = 4;

export interface SaveData {
  version: number;
  settings: Settings;
  /** Completed region id → best rating. */
  completed: Record<string, RatingId>;
  /** Owned upgrade ids. */
  upgrades: string[];
  /** Unlocked duel ability ids (the starters are always in). */
  abilities: string[];
  /** The 3 equipped duel abilities. */
  loadout: string[];
  /** Region-1 tutorial hint chips: ids already shown, skipped by the player, or finished with the first run. */
  tutorial: TutorialSave;
  /** True once Region 4 (Krampus) is beaten. */
  gameComplete?: boolean;
  /** Placeholder flag unlocked on game completion. */
  newGamePlus?: boolean;
  /** The "Breaking news" intro has played (it only auto-plays on a new game). */
  introSeen: boolean;
  /** Per completed region: what the best run delivered / won (for the ending's results). */
  stats: Record<string, RegionStats>;
}

export interface RegionStats {
  delivered: number;
  right: number;
  duelsWon: number;
  elves: number;
}

export interface TutorialSave {
  seen: string[];
  skipped: boolean;
  done: boolean;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function freshSave(settings: Settings, starters: readonly string[] = []): SaveData {
  return { version: SAVE_VERSION, settings: { ...settings }, completed: {}, upgrades: [], abilities: [...starters], loadout: [...starters].slice(0, 3), tutorial: { seen: [], skipped: false, done: false }, gameComplete: false, newGamePlus: false, introSeen: false, stats: {} };
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const uniq = (a: string[]): string[] => [...new Set(a)];

function parseCompleted(x: unknown): Record<string, RatingId> {
  const out: Record<string, RatingId> = {};
  if (typeof x === 'object' && x !== null && !Array.isArray(x)) {
    for (const [k, v] of Object.entries(x)) if (RATING_ORDER.includes(v as RatingId)) out[k] = v as RatingId;
  }
  return out;
}

function parseStats(x: unknown): Record<string, RegionStats> {
  const out: Record<string, RegionStats> = {};
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return out;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  for (const [k, v] of Object.entries(x)) {
    if (typeof v !== 'object' || v === null) continue;
    const o = v as Record<string, unknown>;
    out[k] = { delivered: n(o.delivered), right: n(o.right), duelsWon: n(o.duelsWon), elves: n(o.elves) };
  }
  return out;
}

function parseTutorial(x: unknown): TutorialSave {
  const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {};
  return { seen: uniq(strings(o.seen)), skipped: o.skipped === true, done: o.done === true };
}

/** Each setting on its own: a wrong type or a NaN volume falls back to the default. */
function parseSavedSettings(x: unknown, d: Settings): Settings {
  const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {};
  const vol = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : def);
  const flag = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  return {
    musicVolume: vol(o.musicVolume, d.musicVolume), sfxVolume: vol(o.sfxVolume, d.sfxVolume),
    outline: flag(o.outline, d.outline), reduceShake: flag(o.reduceShake, d.reduceShake), showHints: flag(o.showHints, d.showHints),
    difficulty: isDifficulty(o.difficulty) ? o.difficulty : d.difficulty,
  };
}

/**
 * Bring any older save to the current schema. v1 (M0) held settings + upgrades + abilities and no completed regions.
 * Returns null when the data is not a save at all.
 */
export function migrateSave(raw: unknown, defaults: Settings, starters: readonly string[]): SaveData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  const version = typeof p.version === 'number' ? p.version : 0;
  if (version < 1 || version > SAVE_VERSION) return null;
  const settings = parseSavedSettings(p.settings, defaults);
  const abilities = uniq([...starters, ...strings(p.abilities)]);
  const loadout = strings(p.loadout).filter((id) => abilities.includes(id));
  return {
    version: SAVE_VERSION,
    settings,
    completed: version >= 2 ? parseCompleted(p.completed) : {},
    upgrades: uniq(strings(p.upgrades)),
    abilities,
    loadout: uniq(loadout).length === 3 ? uniq(loadout) : [...starters].slice(0, 3),
    tutorial: parseTutorial(p.tutorial),
    gameComplete: p.gameComplete === true,
    newGamePlus: p.newGamePlus === true,
    // v3 saves have no intro flag: a player who already finished a region has long since seen it.
    introSeen: p.introSeen === true || (version < 4 && Object.keys(parseCompleted(p.completed)).length > 0),
    stats: parseStats(p.stats),
  };
}

export function loadSave(defaults: Settings, storage: StorageLike | null = defaultStorage(), starters: readonly string[] = []): SaveData {
  const fresh = freshSave(defaults, starters);
  if (!storage) return fresh;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const save = migrateSave(JSON.parse(raw), defaults, starters);
    if (save) return save;
    storage.setItem(BACKUP_KEY, raw); // from a newer version: keep it, the next write replaces it
    return fresh;
  } catch {
    return fresh;
  }
}

export function writeSave(data: SaveData, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked: ignore */
  }
}
