import type { Json, V } from '../data/validate';

/**
 * The one place upgrades and the difficulty touch the game. Systems ask `mods.get(stat, base)` and never check which upgrades are owned.
 * Effects are `add` (summed first) or `mul` (multiplied after): get = (base + Σadd) × Πmul. Pure.
 */
export const STAT_IDS = [
  'noise.footstep', 'speed.run', 'health.max', 'health.invuln', 'heal.cookies', 'wanted.decay', 'wake.fill',
  'melee.damage', 'duel.saves', 'duel.grace', 'riddle.seconds', 'dash.cooldown', 'dawn.seconds', 'ability.cooldown',
  // Mostly difficulty (data/difficulty.json)
  'vision.range', 'vision.angle', 'awareness.build', 'awareness.decay', 'enemy.patrol', 'enemy.chase', 'wanted.gain', 'reinforce.count',
  'wake.hearing', 'parent.vision', 'parent.chase', 'parent.build', 'duel.enemyHp', 'duel.enemyDamage', 'duel.windup', 'spirit.gain', 'spirit.start',
] as const;
export type StatId = (typeof STAT_IDS)[number];

export interface Effect {
  stat: StatId;
  op: 'add' | 'mul';
  value: number;
}

/** A JSON list of effects (upgrades.json, difficulty.json). */
export function parseEffects(v: V, raw: Json, path: string): Effect[] {
  return v.arr(raw, path).map((e, j): Effect => {
    const p = `${path}[${j}]`;
    const eo = v.obj(e, p);
    const stat = v.str(eo.stat, `${p}.stat`);
    if (!(STAT_IDS as readonly string[]).includes(stat)) v.fail(`${p}.stat`, `unknown stat "${stat}"`);
    const op = v.str(eo.op, `${p}.op`);
    if (op !== 'add' && op !== 'mul') v.fail(`${p}.op`, 'must be "add" or "mul"');
    return { stat: stat as StatId, op: op as 'add' | 'mul', value: v.num(eo.value, `${p}.value`) };
  });
}

export class Modifiers {
  private adds = new Map<StatId, number>();
  private muls = new Map<StatId, number>();

  constructor(effects: Effect[] = []) {
    this.rebuild(effects);
  }

  rebuild(effects: Effect[]): void {
    this.adds.clear();
    this.muls.clear();
    for (const e of effects) {
      if (e.op === 'add') this.adds.set(e.stat, (this.adds.get(e.stat) ?? 0) + e.value);
      else this.muls.set(e.stat, (this.muls.get(e.stat) ?? 1) * e.value);
    }
  }

  get(stat: StatId, base: number): number {
    return (base + (this.adds.get(stat) ?? 0)) * (this.muls.get(stat) ?? 1);
  }

  /** Integer stats (max health, damage, saves). */
  getInt(stat: StatId, base: number): number {
    return Math.max(0, Math.round(this.get(stat, base)));
  }
}
