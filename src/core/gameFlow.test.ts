import { describe, expect, it } from 'vitest';
import { EventBus } from './events';
import { GameFlow, flowStep, type FlowGuards, type FlowState } from './gameFlow';
import { Progress } from './progress';
import { freshSave, loadSave, writeSave, type SaveData, type StorageLike } from './save';
import { parseRegions, REGIONS } from '../systems/regions';
import { UPGRADES } from '../systems/upgrades';
import { PROGRESSION } from '../systems/progressionConfig';
import { ABILITY_IDS } from '../systems/combat/combatConfig';
import type { RegionResult } from '../systems/runStats';
import type { Settings } from './settings';

const defaults: Settings = { musicVolume: 0.5, sfxVolume: 0.5, outline: true, reduceShake: false };
const starters = PROGRESSION.starterAbilities;

const result = (regionId: string, over: Partial<RegionResult> = {}): RegionResult => ({
  regionId, delivered: 5, total: 5, secondsLeft: 180, dawnSeconds: 360, right: 5, gifts: [], spotted: 0, woken: 0, duelsWon: 0, ...over,
});

function mem(): StorageLike & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

function setup(regions = REGIONS, storage = mem()) {
  const bus = new EventBus();
  const save: SaveData = loadSave(defaults, storage, starters);
  const progress = new Progress(save, { regions, upgrades: UPGRADES, starters, allAbilities: [...ABILITY_IDS], write: (d) => writeSave(d, storage) });
  const flow = new GameFlow(bus, progress, regions, PROGRESSION.rating);
  const scenes: { to: string; params?: Record<string, unknown> }[] = [];
  bus.on('scene:change', (e) => scenes.push(e));
  return { bus, progress, flow, scenes, storage };
}

const guards = (over: Partial<FlowGuards> = {}): FlowGuards => ({
  canEnter: () => true, routeDone: () => false, summarise: (r) => ({ result: r, rating: 'nice', newAbility: null, newBest: true }), ...over,
});

describe('flowStep (pure transitions)', () => {
  const s = (name: FlowState['name']): FlowState => (name === 'region' ? { name, regionId: 'r1', attempt: 1 } : name === 'draft' ? { name, regionId: 'r1' } : { name } as FlowState);
  it('home → region → summary → draft → home', () => {
    let st: FlowState = { name: 'home' };
    st = flowStep(st, { type: 'fly', regionId: 'r1' }, guards());
    expect(st).toEqual({ name: 'region', regionId: 'r1', attempt: 1 });
    st = flowStep(st, { type: 'regionDone', result: result('r1') }, guards());
    expect(st.name).toBe('summary');
    st = flowStep(st, { type: 'summaryContinue' }, guards());
    expect(st).toEqual({ name: 'draft', regionId: 'r1' });
    st = flowStep(st, { type: 'draftDone' }, guards());
    expect(st.name).toBe('home');
  });
  it('the draft leads to the ending once the whole route is done, and the ending back to the map', () => {
    expect(flowStep(s('draft'), { type: 'draftDone' }, guards({ routeDone: () => true })).name).toBe('ending');
    expect(flowStep(s('ending'), { type: 'endingDone' }, guards()).name).toBe('home');
  });
  it('after the finale, replaying an earlier region drafts back home (BUGS.md B26)', () => {
    const g = guards({ routeDone: (id) => id === 'r4' });
    expect(flowStep({ name: 'draft', regionId: 'r1' }, { type: 'draftDone' }, g).name).toBe('home');
    expect(flowStep({ name: 'draft', regionId: 'r4' }, { type: 'draftDone' }, g).name).toBe('ending');
  });
  it('refuses regions that cannot be entered', () => {
    const w = s('home');
    expect(flowStep(w, { type: 'fly', regionId: 'r2' }, guards({ canEnter: () => false }))).toBe(w);
  });
  it('ignores events from the wrong state', () => {
    const t = s('home');
    expect(flowStep(t, { type: 'summaryContinue' }, guards())).toBe(t);
    expect(flowStep(t, { type: 'draftDone' }, guards())).toBe(t);
    const w = s('home');
    expect(flowStep(w, { type: 'regionDone', result: result('r1') }, guards())).toBe(w);
    // A result for another region is not this region's result.
    const r = s('region');
    expect(flowStep(r, { type: 'regionDone', result: result('r9') }, guards())).toBe(r);
  });
  it('retry restarts the same region with a new attempt number', () => {
    expect(flowStep(s('region'), { type: 'retry' }, guards())).toEqual({ name: 'region', regionId: 'r1', attempt: 2 });
    expect(flowStep(s('home'), { type: 'retry' }, guards()).name).toBe('home');
  });
});

describe('GameFlow', () => {
  it('walks home → R1 → summary → draft → home and asks for the right scenes', () => {
    const { flow, scenes, progress } = setup();
    flow.dispatch({ type: 'fly', regionId: 'r1_village' });
    flow.dispatch({ type: 'regionDone', result: result('r1_village') });
    expect(flow.state.name).toBe('summary');
    flow.dispatch({ type: 'summaryContinue' });
    flow.dispatch({ type: 'draftDone' });
    expect(scenes.map((x) => x.to)).toEqual(['exterior', 'summary', 'draft', 'home']);
    expect(scenes[0]!.params).toMatchObject({ level: 'r1_village', regionId: 'r1_village', attempt: 1 });
    expect(progress.completed.has('r1_village')).toBe(true);
  });
  it('cannot fly into an unbuilt region ("coming soon") or one the route has not reached', () => {
    const { flow } = setup();
    expect(flow.dispatch({ type: 'fly', regionId: 'r2_city' })).toBe(false);
    expect(flow.dispatch({ type: 'fly', regionId: 'r4_pole' })).toBe(false);
    expect(flow.state.name).toBe('home');
  });
  it('completing R1 saves immediately (autosave at the summary): rating, unlocked ability', () => {
    const { flow, storage, progress } = setup();
    flow.dispatch({ type: 'fly', regionId: 'r1_village' });
    flow.dispatch({ type: 'regionDone', result: result('r1_village') });
    const s = flow.state as FlowState;
    expect(s.name === 'summary' && s.info.rating).toBe('nice');
    expect(s.name === 'summary' && s.info.newAbility).toBe('reindeer_charge');
    const back = loadSave(defaults, storage, starters);
    expect(back.completed).toEqual({ r1_village: 'nice' });
    expect(back.abilities).toContain('reindeer_charge');
    expect(progress.abilities).toContain('reindeer_charge');
  });
  it('a worse replay keeps the best rating and unlocks nothing twice', () => {
    const { flow, progress } = setup();
    progress.completeRegion('r1_village', 'nice');
    flow.state = { name: 'region', regionId: 'r1_village', attempt: 1 };
    flow.dispatch({ type: 'regionDone', result: result('r1_village', { right: 0, spotted: 9, woken: 3, secondsLeft: 0 }) });
    const s = flow.state as FlowState;
    expect(s.name === 'summary' && s.info.rating).toBe('legally_questionable');
    expect(s.name === 'summary' && s.info.newAbility).toBeNull();
    expect(progress.bestRating('r1_village')).toBe('nice');
  });
  it('retry after an arrest or dawn failure restarts the region and keeps upgrades and unlocks', () => {
    const { flow, progress, scenes } = setup();
    progress.completeRegion('r1_village', 'naughty');
    progress.addUpgrade('cardio');
    flow.state = { name: 'home' };
    flow.dispatch({ type: 'fly', regionId: 'r1_village' });
    scenes.length = 0;
    flow.dispatch({ type: 'retry' });
    flow.dispatch({ type: 'retry' });
    expect(scenes.map((x) => x.to)).toEqual(['exterior', 'exterior']);
    expect(scenes[1]!.params).toMatchObject({ attempt: 3 });
    expect(progress.hasUpgrade('cardio')).toBe(true);
    expect(progress.abilities).toContain('reindeer_charge');
    expect(progress.completed.has('r1_village')).toBe(true);
  });
  it('flow events travel over the bus, so scenes never import the flow', () => {
    const { bus, flow } = setup();
    bus.emit('flow:event', { type: 'fly', regionId: 'r1_village' });
    expect(flow.state.name).toBe('region');
  });
  it('with every region built, finishing the last one ends the game after the draft', () => {
    const all = parseRegions({ regions: REGIONS.map((r) => ({ ...r, level: r.level ?? 'r1_village', available: true })) });
    const { flow } = setup(all);
    for (const r of all) {
      expect(flow.dispatch({ type: 'fly', regionId: r.id })).toBe(true);
      flow.dispatch({ type: 'regionDone', result: result(r.id) });
      flow.dispatch({ type: 'summaryContinue' });
      flow.dispatch({ type: 'draftDone' });
    }
    expect(flow.state.name).toBe('ending');
    flow.dispatch({ type: 'endingDone' });
    expect(flow.state.name).toBe('home');
  });
  it('debug: forceComplete finishes a region from any state', () => {
    const { flow } = setup();
    flow.dispatch({ type: 'forceComplete', result: result('r1_village') });
    expect(flow.state.name).toBe('summary');
  });
});

describe('Progress', () => {
  it('upgrades feed the modifiers, and reset forgets progress but not settings', () => {
    const save = freshSave(defaults, starters);
    save.settings.musicVolume = 0.3;
    const writes: SaveData[] = [];
    const p = new Progress(save, { regions: REGIONS, upgrades: UPGRADES, starters, allAbilities: [...ABILITY_IDS], write: (d) => writes.push(structuredClone(d)) });
    p.addUpgrade('cardio');
    p.addUpgrade('cardio');
    expect(p.upgrades).toEqual(['cardio']);
    expect(p.mods.get('speed.run', 5)).toBeCloseTo(5.6);
    p.unlockAllAbilities();
    expect(p.abilities).toHaveLength(ABILITY_IDS.length);
    p.setLoadout(['reindeer_charge', 'gift_decoy', 'candy_cane_hook']);
    expect(p.loadout).toEqual(['reindeer_charge', 'gift_decoy', 'candy_cane_hook']);
    p.setLoadout(['nonsense']);
    expect(p.loadout).toHaveLength(3);
    p.reset();
    expect(p.upgrades).toEqual([]);
    expect(p.mods.get('speed.run', 5)).toBe(5);
    expect(p.loadout).toEqual(starters);
    expect(save.settings.musicVolume).toBe(0.3);
    expect(writes.length).toBe(1);
  });
  it('a loadout cannot hold abilities that are still locked', () => {
    const p = new Progress(freshSave(defaults, starters), { regions: REGIONS, upgrades: UPGRADES, starters, allAbilities: [...ABILITY_IDS], write: () => {} });
    p.setLoadout(['gift_decoy', 'snowball', 'coal_bomb']);
    expect(p.loadout).toEqual(starters);
  });
});
