/** Santa's melee / health / auto-aim numbers (data/player.json "combat") and the three abilities (data/abilities.json). */
import { V, type Json } from '../../data/validate';

export interface MeleeConfig {
  /** Damage of combo steps 1, 2, 3. */
  damage: [number, number, number];
  /** Reach from Santa's centre to the edge of a target (m). */
  range: number;
  arcDeg: number;
  /** Whole swing (s). */
  seconds: number;
  /** Fraction of the swing at which the hit lands (0..1). */
  hitAt: number;
  /** After a swing: press again within this to chain the next combo step. */
  comboWindow: number;
  /** Knockback speed for combo steps 1, 2, 3. */
  knockback: [number, number, number];
  hitStopMs: number;
  /** Santa steps forward this far (m) with each swing. */
  step: number;
}

export interface CombatConfig {
  hp: number;
  invulnSeconds: number;
  hurtKnockback: number;
  hurtShake: number;
  melee: MeleeConfig;
}

export function parseCombat(v: V, raw: Json): CombatConfig {
  const o = v.obj(raw, 'combat');
  const m = v.obj(o.melee, 'combat.melee');
  const kb = v.arr(m.knockback, 'combat.melee.knockback').map((x, i) => v.num(x, `combat.melee.knockback[${i}]`, 0));
  if (kb.length !== 3) v.fail('combat.melee.knockback', 'needs 3 values (combo steps 1-3)');
  const dm = v.arr(m.damage, 'combat.melee.damage').map((x, i) => v.num(x, `combat.melee.damage[${i}]`, 0));
  if (dm.length !== 3) v.fail('combat.melee.damage', 'needs 3 values (combo steps 1-3)');
  const n = (x: Record<string, Json>, k: string, p: string, min = 0, max = Infinity) => v.num(x[k], `${p}.${k}`, min, max);
  return {
    hp: n(o, 'hp', 'combat', 1),
    invulnSeconds: n(o, 'invulnSeconds', 'combat'),
    hurtKnockback: n(o, 'hurtKnockback', 'combat'),
    hurtShake: n(o, 'hurtShake', 'combat'),
    melee: {
      damage: [dm[0]!, dm[1]!, dm[2]!], range: n(m, 'range', 'combat.melee', 0.1), arcDeg: n(m, 'arcDeg', 'combat.melee', 1, 360),
      seconds: n(m, 'seconds', 'combat.melee', 0.05), hitAt: n(m, 'hitAt', 'combat.melee', 0, 1), comboWindow: n(m, 'comboWindow', 'combat.melee'),
      knockback: [kb[0]!, kb[1]!, kb[2]!], hitStopMs: n(m, 'hitStopMs', 'combat.melee'),
      step: n(m, 'step', 'combat.melee'),
    },
  };
}

export interface SlowConfig { factor: number; seconds: number }

interface AbilityBase { label: string; icon: string; desc: string; cooldown: number }
export interface SnowballConfig extends AbilityBase {
  count: number; fanDeg: number; speed: number; range: number; hitRadius: number; damage: number; knockback: number; slow: SlowConfig;
}
export interface CoalBombConfig extends AbilityBase {
  flightSeconds: number; arcHeight: number; radius: number; damage: number; knockback: number; /** The enemy's attacks miss for this long. */ blindSeconds: number; shake: number;
}
export interface HoHoHoConfig extends AbilityBase { radius: number; stunSeconds: number; shake: number; text: string }
/** Dash through the enemy. */
export interface ReindeerChargeConfig extends AbilityBase { distance: number; speed: number; hitRadius: number; damage: number; knockback: number; shake: number }
/** A fake present: the enemy's next attack targets it. */
export interface GiftDecoyConfig extends AbilityBase { lifeSeconds: number; dropDistance: number; punishSeconds: number; hitRadius: number }
/** Pull the enemy in and cancel its wind-up. */
export interface CandyCaneHookConfig extends AbilityBase { range: number; pullTo: number; pullSpeed: number; damage: number; interruptSeconds: number; shake: number }

export interface AbilitiesConfig {
  snowball: SnowballConfig;
  coalBomb: CoalBombConfig;
  hoHoHo: HoHoHoConfig;
  reindeerCharge: ReindeerChargeConfig;
  giftDecoy: GiftDecoyConfig;
  candyCaneHook: CandyCaneHookConfig;
  ui: { attackLabel: string; dashLabel: string; readyFlashSeconds: number };
  text: { mmph: string };
}

/** Ids as written in data (abilities.json keys, the save's loadout). */
export const ABILITY_IDS = ['snowball', 'coal_bomb', 'ho_ho_ho', 'reindeer_charge', 'gift_decoy', 'candy_cane_hook'] as const;
export type AbilityId = (typeof ABILITY_IDS)[number];

export function isAbilityId(id: string): id is AbilityId {
  return (ABILITY_IDS as readonly string[]).includes(id);
}

/** Label / icon / description / cooldown of any ability by id (UI: duel bar, loadout panel). */
export function abilityInfo(cfg: AbilitiesConfig, id: AbilityId): AbilityBase {
  switch (id) {
    case 'snowball': return cfg.snowball;
    case 'coal_bomb': return cfg.coalBomb;
    case 'ho_ho_ho': return cfg.hoHoHo;
    case 'reindeer_charge': return cfg.reindeerCharge;
    case 'gift_decoy': return cfg.giftDecoy;
    case 'candy_cane_hook': return cfg.candyCaneHook;
  }
}

export function parseAbilities(raw: Json, file = 'abilities.json'): AbilitiesConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const num = (x: Record<string, Json>, k: string, p: string, min = 0, max = Infinity) => v.num(x[k], `${p}.${k}`, min, max);
  const str = (x: Record<string, Json>, k: string, p: string) => v.str(x[k], `${p}.${k}`);
  const base = (x: Record<string, Json>, p: string): AbilityBase => ({ label: str(x, 'label', p), icon: str(x, 'icon', p), desc: str(x, 'desc', p), cooldown: num(x, 'cooldown', p, 0.1) });
  const sb = v.obj(o.snowball, 'snowball');
  const sl = v.obj(sb.slow, 'snowball.slow');
  const cb = v.obj(o.coal_bomb, 'coal_bomb');
  const hh = v.obj(o.ho_ho_ho, 'ho_ho_ho');
  const rc = v.obj(o.reindeer_charge, 'reindeer_charge');
  const gd = v.obj(o.gift_decoy, 'gift_decoy');
  const ch = v.obj(o.candy_cane_hook, 'candy_cane_hook');
  const ui = v.obj(o.ui, 'ui');
  const tx = v.obj(o.text, 'text');
  return {
    snowball: {
      ...base(sb, 'snowball'),
      count: num(sb, 'count', 'snowball', 1, 9), fanDeg: num(sb, 'fanDeg', 'snowball', 0, 180), speed: num(sb, 'speed', 'snowball', 0.1),
      range: num(sb, 'range', 'snowball', 0.1), hitRadius: num(sb, 'hitRadius', 'snowball', 0.05), damage: num(sb, 'damage', 'snowball'),
      knockback: num(sb, 'knockback', 'snowball'), slow: { factor: num(sl, 'factor', 'snowball.slow', 0, 1), seconds: num(sl, 'seconds', 'snowball.slow') },
    },
    coalBomb: {
      ...base(cb, 'coal_bomb'),
      flightSeconds: num(cb, 'flightSeconds', 'coal_bomb', 0.05), arcHeight: num(cb, 'arcHeight', 'coal_bomb'), radius: num(cb, 'radius', 'coal_bomb', 0.1),
      damage: num(cb, 'damage', 'coal_bomb'), knockback: num(cb, 'knockback', 'coal_bomb'), blindSeconds: num(cb, 'blindSeconds', 'coal_bomb'),
      shake: num(cb, 'shake', 'coal_bomb'),
    },
    hoHoHo: {
      ...base(hh, 'ho_ho_ho'),
      radius: num(hh, 'radius', 'ho_ho_ho', 0.1), stunSeconds: num(hh, 'stunSeconds', 'ho_ho_ho'), shake: num(hh, 'shake', 'ho_ho_ho'), text: str(hh, 'text', 'ho_ho_ho'),
    },
    reindeerCharge: {
      ...base(rc, 'reindeer_charge'),
      distance: num(rc, 'distance', 'reindeer_charge', 0.5), speed: num(rc, 'speed', 'reindeer_charge', 1), hitRadius: num(rc, 'hitRadius', 'reindeer_charge', 0.1),
      damage: num(rc, 'damage', 'reindeer_charge'), knockback: num(rc, 'knockback', 'reindeer_charge'), shake: num(rc, 'shake', 'reindeer_charge'),
    },
    giftDecoy: {
      ...base(gd, 'gift_decoy'),
      lifeSeconds: num(gd, 'lifeSeconds', 'gift_decoy', 0.5), dropDistance: num(gd, 'dropDistance', 'gift_decoy'), punishSeconds: num(gd, 'punishSeconds', 'gift_decoy'),
      hitRadius: num(gd, 'hitRadius', 'gift_decoy', 0.1),
    },
    candyCaneHook: {
      ...base(ch, 'candy_cane_hook'),
      range: num(ch, 'range', 'candy_cane_hook', 0.5), pullTo: num(ch, 'pullTo', 'candy_cane_hook', 0.5), pullSpeed: num(ch, 'pullSpeed', 'candy_cane_hook', 1),
      damage: num(ch, 'damage', 'candy_cane_hook'), interruptSeconds: num(ch, 'interruptSeconds', 'candy_cane_hook'), shake: num(ch, 'shake', 'candy_cane_hook'),
    },
    ui: { attackLabel: str(ui, 'attackLabel', 'ui'), dashLabel: str(ui, 'dashLabel', 'ui'), readyFlashSeconds: num(ui, 'readyFlashSeconds', 'ui', 0) },
    text: { mmph: str(tx, 'mmph', 'text') },
  };
}
