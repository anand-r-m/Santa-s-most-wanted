import { describe, expect, it } from 'vitest';
import { Modifiers, STAT_IDS, type StatId } from './modifiers';
import { draftCards, effectsOf, parseUpgrades, UPGRADES, upgradeById, RARITIES } from './upgrades';
import { bestRating, rate, ratingScore, RATING_ORDER, type RatingInput } from './rating';
import { PROGRESSION, parseProgression, fmt } from './progressionConfig';
import { allCompleted, isEnterable, nextRegion, parseRegions, REGIONS, regionStatus } from './regions';
import { LOADOUT_SIZE, setSlot, validateLoadout } from './loadout';
import { ABILITY_IDS, parseAbilities } from './combat/combatConfig';
import { mulberry32 } from '../core/rng';
import upgradesJson from '../data/upgrades.json';
import abilitiesJson from '../data/abilities.json';
import progressionJson from '../data/progression.json';

const LEVELS = import.meta.glob('../data/regions/*.json');

describe('modifiers', () => {
  it('adds first, then multiplies, per stat', () => {
    const m = new Modifiers([{ stat: 'speed.run', op: 'mul', value: 1.5 }, { stat: 'speed.run', op: 'add', value: 2 }, { stat: 'health.max', op: 'add', value: 1 }]);
    expect(m.get('speed.run', 4)).toBe(9);
    expect(m.getInt('health.max', 5)).toBe(6);
    expect(m.get('wake.fill', 1)).toBe(1);
  });
  it('rebuild replaces the previous effects', () => {
    const m = new Modifiers([{ stat: 'speed.run', op: 'mul', value: 2 }]);
    m.rebuild([]);
    expect(m.get('speed.run', 4)).toBe(4);
  });
});

describe('upgrades.json', () => {
  it('has about 14 upgrades, all three rarities, funny one-liners, known stats', () => {
    expect(UPGRADES.upgrades.length).toBeGreaterThanOrEqual(13);
    for (const r of RARITIES) expect(UPGRADES.upgrades.some((u) => u.rarity === r), r).toBe(true);
    for (const u of UPGRADES.upgrades) {
      expect(u.desc.length, u.id).toBeGreaterThan(10);
      for (const e of u.effects) expect(STAT_IDS).toContain(e.stat);
    }
  });
  it('rejects an unknown stat with a readable path', () => {
    const bad = structuredClone(upgradesJson) as { upgrades: { effects: { stat: string }[] }[] };
    bad.upgrades[0]!.effects[0]!.stat = 'bogus';
    expect(() => parseUpgrades(bad)).toThrow(/upgrades\[0\]\.effects\[0\]\.stat/);
  });

  // [upgrade id, stat, base, expected]: each upgrade changes the right stat by the described amount.
  const cases: [string, StatId, number, number][] = [
    ['soft_boots', 'noise.footstep', 10, 6],
    ['cardio', 'speed.run', 5, 5.6],
    ['extra_cookie', 'health.max', 5, 6],
    ['milk_connoisseur', 'heal.cookies', 1, 2],
    ['sneaky_bells', 'wanted.decay', 0.1, 0.15],
    ['deep_sleeper', 'wake.fill', 0.4, 0.3],
    ['candy_polish', 'melee.damage', 1, 2],
    ['long_grace', 'duel.grace', 4, 6],
    ['tax_loophole', 'riddle.seconds', 20, 28],
    ['diplomatic_immunity', 'duel.saves', 0, 1],
    ['espresso', 'dash.cooldown', 1, 0.8],
    ['jingle_discount', 'ability.cooldown', 10, 8],
    ['cocoa_thermos', 'health.invuln', 1, 1.5],
    ['big_sack', 'dawn.seconds', 360, 414],
  ];
  it.each(cases)('%s changes %s from %d to %d (and nothing else)', (id, stat, base, expected) => {
    const m = new Modifiers(effectsOf([id]));
    expect(m.get(stat, base)).toBeCloseTo(expected, 6);
    for (const other of STAT_IDS.filter((s) => s !== stat)) expect(m.get(other, 7), other).toBe(7);
  });
  it('covers every upgrade in the pool', () => {
    expect(cases.map((c) => c[0]).sort()).toEqual(UPGRADES.upgrades.map((u) => u.id).sort());
  });
  it('stacks with other owned upgrades and ignores unknown ids', () => {
    const m = new Modifiers(effectsOf(['cardio', 'nope', 'soft_boots']));
    expect(m.get('speed.run', 5)).toBeCloseTo(5.6);
    expect(m.get('noise.footstep', 10)).toBeCloseTo(6);
  });
});

describe('upgrade draft', () => {
  it('draws 3 distinct cards and never an owned one', () => {
    const owned = ['cardio', 'soft_boots', 'extra_cookie'];
    for (let seed = 1; seed <= 200; seed++) {
      const cards = draftCards(owned, mulberry32(seed));
      expect(cards).toHaveLength(3);
      expect(new Set(cards.map((c) => c.id)).size).toBe(3);
      for (const c of cards) expect(owned).not.toContain(c.id);
    }
  });
  it('offers fewer cards when the pool runs dry, and none when everything is owned', () => {
    const all = UPGRADES.upgrades.map((u) => u.id);
    expect(draftCards(all.slice(1), mulberry32(1))).toHaveLength(1);
    expect(draftCards(all, mulberry32(1))).toEqual([]);
  });
  it('rarity weights: commons turn up far more often than legendaries', () => {
    const rng = mulberry32(42);
    const count = { common: 0, rare: 0, legendary: 0 };
    for (let i = 0; i < 4000; i++) for (const c of draftCards([], rng)) count[c.rarity]++;
    // per card: weight 60 vs 8, and 7 commons vs 2 legendaries in the pool.
    expect(count.common).toBeGreaterThan(count.rare);
    expect(count.rare).toBeGreaterThan(count.legendary);
    expect(count.legendary).toBeGreaterThan(0);
    const perCard = (r: 'common' | 'legendary') => count[r] / UPGRADES.upgrades.filter((u) => u.rarity === r).length;
    expect(perCard('common') / perCard('legendary')).toBeGreaterThan(3);
  });
  it('is deterministic for a seed', () => {
    expect(draftCards([], mulberry32(9)).map((c) => c.id)).toEqual(draftCards([], mulberry32(9)).map((c) => c.id));
  });
  it('upgradeById finds cards', () => {
    expect(upgradeById('cardio')?.name).toContain('Cardio');
  });
});

describe('rating', () => {
  const R = PROGRESSION.rating;
  const base: RatingInput = { delivered: 5, right: 5, spotted: 0, woken: 0, duelsWon: 0, timeFraction: 0.5 };
  it('computes points from data: gifts + right gifts + time − spotted − woken', () => {
    const s = ratingScore(R, base);
    expect(s).toBe(5 * R.points.gift + 5 * R.points.rightGift + 0.5 * R.points.timeLeft);
    expect(ratingScore(R, { ...base, spotted: 2, woken: 1 })).toBe(s - 2 * R.penalties.spotted - R.penalties.woken);
  });
  it('a clean run is Nice, a sloppy one Naughty, a disaster Legally Questionable', () => {
    expect(rate(R, base)).toBe('nice');
    expect(rate(R, { ...base, right: 2, spotted: 4, timeFraction: 0.1 })).toBe('naughty');
    expect(rate(R, { delivered: 5, right: 0, spotted: 9, woken: 3, duelsWon: 0, timeFraction: 0 })).toBe('legally_questionable');
  });
  it('thresholds are inclusive', () => {
    const exact = { delivered: 0, right: 0, spotted: 0, woken: 0, duelsWon: 0, timeFraction: R.thresholds.nice / R.points.timeLeft };
    if (exact.timeFraction <= 1) expect(rate(R, exact)).toBe('nice');
    expect(rate({ ...R, thresholds: { nice: 10, naughty: 5 } }, { ...base, delivered: 0, right: 0, timeFraction: 0, duelsWon: 3 })).toBe('naughty');
  });
  it('time left is clamped to 0..1', () => {
    expect(ratingScore(R, { ...base, timeFraction: 5 })).toBe(ratingScore(R, { ...base, timeFraction: 1 }));
    expect(ratingScore(R, { ...base, timeFraction: -1 })).toBe(ratingScore(R, { ...base, timeFraction: 0 }));
  });
  it('bestRating keeps the better one', () => {
    expect(bestRating('naughty', 'nice')).toBe('nice');
    expect(bestRating('nice', 'legally_questionable')).toBe('nice');
    expect(bestRating(undefined, 'naughty')).toBe('naughty');
    expect(RATING_ORDER[0]).toBe('legally_questionable');
  });
  it('rejects inverted thresholds', () => {
    const bad = structuredClone(progressionJson) as { rating: { thresholds: { nice: number; naughty: number } } };
    bad.rating.thresholds = { nice: 10, naughty: 20 };
    expect(() => parseProgression(bad)).toThrow(/thresholds/);
  });
  it('fmt fills {vars}', () => {
    expect(fmt('Fly to {name} ›', { name: 'Kerala' })).toBe('Fly to Kerala ›');
  });
});

describe('regions.json', () => {
  it('lists the 4 regions in order; R1, R2 and R3 are built', () => {
    expect(REGIONS.map((r) => r.id)).toEqual(['r1_village', 'r2_city', 'r3_kerala', 'r4_pole']);
    expect(REGIONS.filter((r) => r.available).map((r) => r.id)).toEqual(['r1_village', 'r2_city', 'r3_kerala', 'r4_pole']);
  });
  it('every available region has a level file', () => {
    for (const r of REGIONS.filter((x) => x.available)) expect(Object.keys(LEVELS).some((p) => p.endsWith(`/${r.level}.json`)), r.id).toBe(true);
  });
  it('R1..R3 unlock the new duel abilities, all of which exist', () => {
    expect(REGIONS.map((r) => r.unlocks)).toEqual(['reindeer_charge', 'gift_decoy', 'candy_cane_hook', null]);
    for (const r of REGIONS) if (r.unlocks) expect(ABILITY_IDS).toContain(r.unlocks);
  });
  it('an available region needs a level', () => {
    expect(() => parseRegions({ regions: [{ id: 'a', name: 'A', blurb: '', level: null, order: 1, unlocks: null, available: true, map: [0, 0] }] })).toThrow(/level/);
  });
  it('enterable only when built and the route reached it; "next" is the first unfinished one', () => {
    const none = new Set<string>();
    expect(isEnterable(REGIONS[0]!, none)).toBe(true);
    expect(isEnterable(REGIONS[1]!, none)).toBe(false);
    expect(nextRegion(none)?.id).toBe('r1_village');
    // R2 unlocks after R1; R3 unlocks after R2; R4 is unbuilt ("coming soon").
    const r1 = new Set(['r1_village']);
    expect(isEnterable(REGIONS[1]!, r1)).toBe(true);
    expect(regionStatus(REGIONS[1]!, r1)).toBe('next');
    expect(regionStatus(REGIONS[0]!, r1)).toBe('completed');
    const r2 = new Set(['r1_village', 'r2_city']);
    expect(isEnterable(REGIONS[2]!, r2)).toBe(true);
    expect(regionStatus(REGIONS[2]!, r2)).toBe('next');
    const r3 = new Set(['r1_village', 'r2_city', 'r3_kerala']);
    expect(isEnterable(REGIONS[3]!, r3)).toBe(true);
    expect(regionStatus(REGIONS[3]!, r3)).toBe('next');
    expect(nextRegion(r1)).toBe(REGIONS[1]);
    expect(nextRegion(r2)).toBe(REGIONS[2]);
    expect(nextRegion(r3)).toBe(REGIONS[3]);
  });
  it('built regions plug in as data: flipping `available` is enough', () => {
    const list = parseRegions({ regions: REGIONS.map((r) => ({ ...r, level: r.level ?? 'x', available: true })) });
    const r1 = new Set(['r1_village']);
    expect(nextRegion(r1, list)?.id).toBe('r2_city');
    expect(regionStatus(list[2]!, r1, list)).toBe('locked');
    expect(allCompleted(new Set(list.map((r) => r.id)), list)).toBe(true);
    expect(allCompleted(r1, list)).toBe(false);
  });
});

describe('loadout', () => {
  const starters = ['snowball', 'coal_bomb', 'ho_ho_ho'];
  it('abilities.json has all six abilities with descriptions', () => {
    const a = parseAbilities(abilitiesJson);
    expect(a.reindeerCharge.damage).toBe(2);
    expect(a.candyCaneHook.damage).toBe(1);
    expect(ABILITY_IDS).toHaveLength(6);
  });
  it('keeps a valid loadout as is', () => {
    expect(validateLoadout(['ho_ho_ho', 'snowball', 'gift_decoy'], [...starters, 'gift_decoy'], starters)).toEqual(['ho_ho_ho', 'snowball', 'gift_decoy']);
  });
  it('drops locked, unknown and duplicate entries and refills from the starters', () => {
    expect(validateLoadout(['reindeer_charge', 'snowball', 'snowball', 'zzz'], starters, starters)).toEqual(['snowball', 'coal_bomb', 'ho_ho_ho']);
    expect(validateLoadout([], starters, starters)).toHaveLength(LOADOUT_SIZE);
  });
  it('setSlot equips an unlocked ability, swaps duplicates, ignores locked ones', () => {
    const un = [...starters, 'reindeer_charge'];
    expect(setSlot(starters, 0, 'reindeer_charge', un)).toEqual(['reindeer_charge', 'coal_bomb', 'ho_ho_ho']);
    expect(setSlot(starters, 0, 'ho_ho_ho', un)).toEqual(['ho_ho_ho', 'coal_bomb', 'snowball']);
    expect(setSlot(starters, 0, 'gift_decoy', un)).toEqual(starters);
    expect(setSlot(starters, 5, 'snowball', un)).toEqual(starters);
  });
});

describe('upgrades reach the configs they modify', () => {
  it('modPlayerConfig applies run speed and dash cooldown', async () => {
    const { modPlayerConfig, parsePlayer } = await import('../entities/playerConfig');
    const playerJson = (await import('../data/player.json')).default;
    const base = parsePlayer(playerJson);
    const m = new Modifiers(effectsOf(['cardio', 'espresso']));
    const c = modPlayerConfig(base, m);
    expect(c.runSpeed).toBeCloseTo(base.runSpeed * 1.12);
    expect(c.dash.cooldown).toBeCloseTo(base.dash.cooldown * 0.8);
    expect(c.walkSpeed).toBe(base.walkSpeed);
    expect(modPlayerConfig(base, new Modifiers()).runSpeed).toBe(base.runSpeed);
  });
});
