/** Regression tests for the stability sweep (docs/BUGS.md, "Stability"). */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EventBus } from './events';
import { Input } from './input/input';
import { Progress } from './progress';
import { BACKUP_KEY, freshSave, loadSave, migrateSave, SAVE_KEY } from './save';
import { DeliverySystem } from '../systems/deliverySystem';
import { REGIONS } from '../systems/regions';
import { UPGRADES } from '../systems/upgrades';
import { ABILITY_IDS } from '../systems/combat/combatConfig';
import { bindModalKeys } from '../ui/modalKeys';
import { HitFlash } from '../render/hitFlash';

const defaults = { musicVolume: 0.6, sfxVolume: 0.8, outline: true, reduceShake: false, showHints: true, difficulty: 'hard' as const };
const starters = ['snowball', 'coal_bomb', 'ho_ho_ho'];

describe('S05: E under another scene', () => {
  it('a suspended delivery system ignores E and drops its prompt, then works again', () => {
    const bus = new EventBus();
    const started: string[] = [], prompts: boolean[] = [];
    bus.on('delivery:start', ({ houseId }) => started.push(houseId));
    bus.on('interact:prompt', (p) => prompts.push(p !== null));
    const sys = new DeliverySystem(bus, [{ id: 'h1', x0: 0, z0: 0, x1: 2, z1: 2 }], { range: 2, dawnSeconds: 100, prompt: { label: 'Deliver', key: 'E' } });
    sys.update(0.1, 2.5, 1);
    sys.setSuspended(true);
    sys.update(0.1, 2.5, 1);
    bus.emit('input:interact', {});
    expect(started).toEqual([]);
    expect(prompts).toEqual([true, false]);
    expect(sys.dawn.secondsLeft).toBeCloseTo(99.8); // the clock keeps running
    sys.setSuspended(false);
    sys.update(0.1, 2.5, 1);
    bus.emit('input:interact', {});
    expect(started).toEqual(['h1']);
  });
});

describe('S11: modal keys while paused', () => {
  it('do nothing while the game is paused', () => {
    let handler: (e: unknown) => void = () => {};
    vi.stubGlobal('window', { addEventListener: (_: string, f: typeof handler) => (handler = f), removeEventListener: () => {} });
    const input = new Input();
    const hit = vi.fn();
    bindModalKeys(input, { KeyE: hit });
    const e = { code: 'KeyE', repeat: false, preventDefault() {} };
    input.frozen = true;
    handler(e);
    expect(hit).not.toHaveBeenCalled();
    input.frozen = false;
    handler(e);
    expect(hit).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

describe('S12 / S21: hostile saves', () => {
  it('unknown ability ids are dropped and the loadout is always 3 real abilities', () => {
    const d = { ...freshSave(defaults, starters), abilities: ['foo', ...starters], loadout: ['foo', 'snowball', 'coal_bomb'] };
    const p = new Progress(d, { regions: REGIONS, upgrades: UPGRADES, starters, allAbilities: [...ABILITY_IDS], write: () => {} });
    expect(p.abilities).not.toContain('foo');
    expect(p.loadout).toHaveLength(3);
    expect(p.loadout.every((id) => (ABILITY_IDS as readonly string[]).includes(id))).toBe(true);
  });
  it('wrong-typed settings fall back one by one', () => {
    const s = migrateSave({ version: 4, settings: { musicVolume: 'loud', sfxVolume: 7, outline: 'yes', reduceShake: true } }, defaults, starters)!;
    expect(s.settings).toEqual({ ...defaults, sfxVolume: 1, reduceShake: true });
  });
  it('a save from a newer version is backed up, not lost', () => {
    const mem = new Map([[SAVE_KEY, '{"version":99}']]);
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => {} };
    expect(loadSave(defaults, storage, starters).completed).toEqual({});
    expect(mem.get(BACKUP_KEY)).toBe('{"version":99}');
  });
  it('an M8 save (v2) loads with its progress', () => {
    const s = migrateSave({ version: 2, settings: { musicVolume: 0.6, sfxVolume: 0.8, outline: true, reduceShake: false }, completed: { r1_village: 'nice' }, upgrades: ['soft_boots'], abilities: [...starters, 'reindeer_charge'], loadout: ['snowball', 'coal_bomb', 'reindeer_charge'] }, defaults, starters)!;
    expect(s).toMatchObject({ completed: { r1_village: 'nice' }, loadout: ['snowball', 'coal_bomb', 'reindeer_charge'], introSeen: true, settings: defaults });
  });
});

describe('S18: hit flash', () => {
  it('leaves the outline hull material alone', () => {
    const root = new THREE.Group(), outline = new THREE.MeshBasicMaterial(), skin = new THREE.MeshStandardMaterial();
    const hull = new THREE.Mesh(new THREE.BufferGeometry(), outline), body = new THREE.Mesh(new THREE.BufferGeometry(), skin);
    hull.userData.outline = true;
    root.add(hull, body);
    new HitFlash(root).set(1);
    expect(hull.material).toBe(outline);
    expect(body.material).not.toBe(skin);
  });
});
