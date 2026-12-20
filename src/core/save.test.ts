import { describe, expect, it } from 'vitest';
import { loadSave, writeSave, SAVE_KEY, SAVE_VERSION, type StorageLike } from './save';
import { applySettingsPatch, parseSettings, type Settings } from './settings';
import settingsJson from '../data/settings.json';

const defaults: Settings = { musicVolume: 0.5, sfxVolume: 0.5, outline: true, reduceShake: false };

function mem(): StorageLike & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

const starters = ['snowball', 'coal_bomb', 'ho_ho_ho'];

describe('save', () => {
  it('round-trips progression + settings', () => {
    const s = mem();
    const d = loadSave(defaults, s, starters);
    d.upgrades.push('cardio');
    d.completed['r1_village'] = 'nice';
    d.abilities.push('reindeer_charge');
    d.loadout = ['reindeer_charge', 'snowball', 'coal_bomb'];
    d.settings.musicVolume = 0.2;
    writeSave(d, s);
    const back = loadSave(defaults, s, starters);
    expect(back).toEqual(d);
    expect(back.version).toBe(SAVE_VERSION);
  });

  it('a fresh save has the starter abilities equipped and nothing completed', () => {
    const f = loadSave(defaults, mem(), starters);
    expect(f.abilities).toEqual(starters);
    expect(f.loadout).toEqual(starters);
    expect(f.completed).toEqual({});
  });

  it('migrates a v1 save (settings + upgrades kept, starters added, no completed regions)', () => {
    const s = mem();
    s.setItem(SAVE_KEY, JSON.stringify({ version: 1, settings: { musicVolume: 0.1 }, unlockedRegions: ['r1_village'], upgrades: ['cardio'], abilities: [] }));
    const m = loadSave(defaults, s, starters);
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.upgrades).toEqual(['cardio']);
    expect(m.settings.musicVolume).toBe(0.1);
    expect(m.settings.sfxVolume).toBe(defaults.sfxVolume);
    expect(m.abilities).toEqual(starters);
    expect(m.completed).toEqual({});
    expect(m.loadout).toEqual(starters);
  });

  it('ignores a future / unknown version and bad rating values', () => {
    const s = mem();
    s.setItem(SAVE_KEY, JSON.stringify({ version: 99, upgrades: ['x'] }));
    expect(loadSave(defaults, s, starters).upgrades).toEqual([]);
    s.setItem(SAVE_KEY, JSON.stringify({ version: 2, completed: { r1_village: 'godlike', r2_city: 'naughty' }, upgrades: [1, 'a', 'a'] }));
    const m = loadSave(defaults, s, starters);
    expect(m.completed).toEqual({ r2_city: 'naughty' });
    expect(m.upgrades).toEqual(['a']);
  });

  it('drops a loadout that holds abilities the save has not unlocked', () => {
    const s = mem();
    s.setItem(SAVE_KEY, JSON.stringify({ version: 2, abilities: [], loadout: ['gift_decoy', 'snowball', 'coal_bomb'] }));
    expect(loadSave(defaults, s, starters).loadout).toEqual(starters);
  });

  it('falls back on corrupt data', () => {
    const s = mem();
    s.setItem(SAVE_KEY, '{nope');
    expect(loadSave(defaults, s, starters).completed).toEqual({});
  });

  it('works without storage', () => {
    expect(loadSave(defaults, null).settings).toEqual(defaults);
  });
});

describe('settings', () => {
  it('parses the shipped settings.json', () => {
    const cfg = parseSettings(settingsJson);
    expect(cfg.camera.yawDeg).toBe(45);
  });

  it('rejects bad values with a path', () => {
    expect(() => parseSettings({ ...settingsJson, defaults: { ...settingsJson.defaults, musicVolume: 3 } })).toThrow(
      /defaults.musicVolume/,
    );
  });

  it('clamps volume patches', () => {
    expect(applySettingsPatch(defaults, { musicVolume: 2 }).musicVolume).toBe(1);
  });
});
