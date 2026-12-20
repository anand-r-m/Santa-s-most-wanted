import { describe, expect, it } from 'vitest';
import { loadSave, writeSave, SAVE_KEY, type StorageLike } from './save';
import { applySettingsPatch, parseSettings, type Settings } from './settings';
import settingsJson from '../data/settings.json';

const defaults: Settings = { musicVolume: 0.5, sfxVolume: 0.5, pixelFilter: false, outline: true };

function mem(): StorageLike & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

describe('save', () => {
  it('round-trips', () => {
    const s = mem();
    const d = loadSave(defaults, s);
    d.upgrades.push('cardio');
    d.settings.pixelFilter = true;
    writeSave(d, s);
    const back = loadSave(defaults, s);
    expect(back.upgrades).toEqual(['cardio']);
    expect(back.settings.pixelFilter).toBe(true);
  });

  it('falls back on corrupt data', () => {
    const s = mem();
    s.setItem(SAVE_KEY, '{nope');
    expect(loadSave(defaults, s).unlockedRegions).toEqual(['r1_village']);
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
