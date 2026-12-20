/** localStorage persistence: settings, unlocked regions, upgrades. Versioned; corrupt data falls back to defaults. */
import type { Settings } from './settings';

export const SAVE_KEY = 'smw.save';
export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  settings: Settings;
  unlockedRegions: string[];
  upgrades: string[];
  abilities: string[];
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

export function freshSave(settings: Settings): SaveData {
  return { version: SAVE_VERSION, settings: { ...settings }, unlockedRegions: ['r1_village'], upgrades: [], abilities: [] };
}

export function loadSave(defaults: Settings, storage: StorageLike | null = defaultStorage()): SaveData {
  const fresh = freshSave(defaults);
  if (!storage) return fresh;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const p = JSON.parse(raw) as Partial<SaveData>;
    if (p.version !== SAVE_VERSION) return fresh;
    return {
      version: SAVE_VERSION,
      settings: { ...defaults, ...(p.settings ?? {}) },
      unlockedRegions: Array.isArray(p.unlockedRegions) ? p.unlockedRegions : fresh.unlockedRegions,
      upgrades: Array.isArray(p.upgrades) ? p.upgrades : [],
      abilities: Array.isArray(p.abilities) ? p.abilities : [],
    };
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
