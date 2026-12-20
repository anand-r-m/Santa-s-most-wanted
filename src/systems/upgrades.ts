/** data/upgrades.json: the passive upgrade pool, rarity weights, and the 3-card draft (pure). */
import { V, type Json } from '../data/validate';
import { STAT_IDS, type Effect, type StatId } from './modifiers';
import upgradesJson from '../data/upgrades.json';

export type Rarity = 'common' | 'rare' | 'legendary';
export const RARITIES: Rarity[] = ['common', 'rare', 'legendary'];

export interface Upgrade {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  desc: string;
  effects: Effect[];
}
export interface RarityDef { label: string; weight: number; color: string }
export interface UpgradesFile {
  draftCount: number;
  rarities: Record<Rarity, RarityDef>;
  upgrades: Upgrade[];
}

export function parseUpgrades(raw: Json, file = 'upgrades.json'): UpgradesFile {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const rr = v.obj(o.rarities, 'rarities');
  const rarities = {} as Record<Rarity, RarityDef>;
  for (const r of RARITIES) {
    const d = v.obj(rr[r], `rarities.${r}`);
    rarities[r] = { label: v.str(d.label, `rarities.${r}.label`), weight: v.num(d.weight, `rarities.${r}.weight`, 0), color: v.color(d.color, `rarities.${r}.color`) };
  }
  const upgrades = v.arr(o.upgrades, 'upgrades').map((u, i): Upgrade => {
    const p = `upgrades[${i}]`;
    const uo = v.obj(u, p);
    const rarity = v.str(uo.rarity, `${p}.rarity`);
    if (!RARITIES.includes(rarity as Rarity)) v.fail(`${p}.rarity`, `must be one of ${RARITIES.join(', ')}`);
    const effects = v.arr(uo.effects, `${p}.effects`).map((e, j): Effect => {
      const eo = v.obj(e, `${p}.effects[${j}]`);
      const stat = v.str(eo.stat, `${p}.effects[${j}].stat`);
      if (!(STAT_IDS as readonly string[]).includes(stat)) v.fail(`${p}.effects[${j}].stat`, `unknown stat "${stat}"`);
      const op = v.str(eo.op, `${p}.effects[${j}].op`);
      if (op !== 'add' && op !== 'mul') v.fail(`${p}.effects[${j}].op`, 'must be "add" or "mul"');
      return { stat: stat as StatId, op: op as 'add' | 'mul', value: v.num(eo.value, `${p}.effects[${j}].value`) };
    });
    if (effects.length === 0) v.fail(`${p}.effects`, 'needs at least one effect');
    return { id: v.str(uo.id, `${p}.id`), name: v.str(uo.name, `${p}.name`), icon: v.str(uo.icon, `${p}.icon`), rarity: rarity as Rarity, desc: v.str(uo.desc, `${p}.desc`), effects };
  });
  if (new Set(upgrades.map((u) => u.id)).size !== upgrades.length) v.fail('upgrades', 'duplicate id');
  const draft = v.obj(o.draft, 'draft');
  return { draftCount: v.num(draft.count, 'draft.count', 1, 6), rarities, upgrades };
}

export const UPGRADES = parseUpgrades(upgradesJson);

export function upgradeById(id: string, file: UpgradesFile = UPGRADES): Upgrade | undefined {
  return file.upgrades.find((u) => u.id === id);
}

/** The effects of every owned upgrade (unknown ids from an old save are ignored). */
export function effectsOf(owned: readonly string[], file: UpgradesFile = UPGRADES): Effect[] {
  return owned.flatMap((id) => upgradeById(id, file)?.effects ?? []);
}

/** Up to `count` distinct unowned upgrades, drawn without replacement, weighted by rarity. */
export function draftCards(owned: readonly string[], rng: () => number, file: UpgradesFile = UPGRADES, count = file.draftCount): Upgrade[] {
  const pool = file.upgrades.filter((u) => !owned.includes(u.id));
  const out: Upgrade[] = [];
  while (out.length < count && pool.length > 0) {
    const total = pool.reduce((s, u) => s + file.rarities[u.rarity].weight, 0);
    let roll = rng() * total;
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= file.rarities[pool[i]!.rarity].weight;
      if (roll < 0) {
        idx = i;
        break;
      }
    }
    out.push(pool.splice(idx, 1)[0]!);
  }
  return out;
}
