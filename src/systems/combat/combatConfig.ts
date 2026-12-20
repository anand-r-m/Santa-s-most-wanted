/** Santa's melee / health / auto-aim numbers (data/player.json "combat") and the three abilities (data/abilities.json). */
import { V, type Json } from '../../data/validate';

export interface MeleeConfig {
  damage: number;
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
  noiseRadius: number;
  /** Santa steps forward this far (m) with each swing. */
  step: number;
}

export interface CombatConfig {
  hp: number;
  invulnSeconds: number;
  hurtKnockback: number;
  hurtShake: number;
  melee: MeleeConfig;
  aim: { range: number; coneDeg: number; fallbackAhead: number };
  fight: { wantedAmount: number; cooldownSeconds: number };
}

export function parseCombat(v: V, raw: Json): CombatConfig {
  const o = v.obj(raw, 'combat');
  const m = v.obj(o.melee, 'combat.melee');
  const kb = v.arr(m.knockback, 'combat.melee.knockback').map((x, i) => v.num(x, `combat.melee.knockback[${i}]`, 0));
  if (kb.length !== 3) v.fail('combat.melee.knockback', 'needs 3 values (combo steps 1-3)');
  const a = v.obj(o.aim, 'combat.aim');
  const f = v.obj(o.fight, 'combat.fight');
  const n = (x: Record<string, Json>, k: string, p: string, min = 0, max = Infinity) => v.num(x[k], `${p}.${k}`, min, max);
  return {
    hp: n(o, 'hp', 'combat', 1),
    invulnSeconds: n(o, 'invulnSeconds', 'combat'),
    hurtKnockback: n(o, 'hurtKnockback', 'combat'),
    hurtShake: n(o, 'hurtShake', 'combat'),
    melee: {
      damage: n(m, 'damage', 'combat.melee'), range: n(m, 'range', 'combat.melee', 0.1), arcDeg: n(m, 'arcDeg', 'combat.melee', 1, 360),
      seconds: n(m, 'seconds', 'combat.melee', 0.05), hitAt: n(m, 'hitAt', 'combat.melee', 0, 1), comboWindow: n(m, 'comboWindow', 'combat.melee'),
      knockback: [kb[0]!, kb[1]!, kb[2]!], hitStopMs: n(m, 'hitStopMs', 'combat.melee'), noiseRadius: n(m, 'noiseRadius', 'combat.melee'),
      step: n(m, 'step', 'combat.melee'),
    },
    aim: { range: n(a, 'range', 'combat.aim', 0.1), coneDeg: n(a, 'coneDeg', 'combat.aim', 1, 360), fallbackAhead: n(a, 'fallbackAhead', 'combat.aim') },
    fight: { wantedAmount: n(f, 'wantedAmount', 'combat.fight'), cooldownSeconds: n(f, 'cooldownSeconds', 'combat.fight') },
  };
}

export interface SlowConfig { factor: number; seconds: number }

export interface SnowballConfig {
  slot: 1; label: string; icon: string; cooldown: number; count: number; fanDeg: number; speed: number; range: number;
  hitRadius: number; damage: number; knockback: number; slow: SlowConfig; lensSeconds: number; phoneSeconds: number; noiseRadius: number;
}
export interface CoalBombConfig {
  slot: 2; label: string; icon: string; cooldown: number; lobDistance: number; flightSeconds: number; arcHeight: number; radius: number;
  damage: number; knockback: number; slow: SlowConfig; cloud: { radius: number; seconds: number; fadeSeconds: number }; shake: number; noiseRadius: number;
}
export interface HoHoHoConfig {
  slot: 3; label: string; icon: string; cooldown: number; radius: number; stunSeconds: number; shake: number;
  noise: { radius: number; awarenessBoost: number }; text: string;
}
export interface AbilitiesConfig {
  snowball: SnowballConfig;
  coalBomb: CoalBombConfig;
  hoHoHo: HoHoHoConfig;
  ui: { attackLabel: string; dashLabel: string; readyFlashSeconds: number };
  text: { mmph: string; noPhone: string };
}

export type AbilityId = 'snowball' | 'coal_bomb' | 'ho_ho_ho';
export const ABILITY_IDS: AbilityId[] = ['snowball', 'coal_bomb', 'ho_ho_ho'];

export function parseAbilities(raw: Json, file = 'abilities.json'): AbilitiesConfig {
  const v = new V(file);
  const o = v.obj(raw, '$');
  const num = (x: Record<string, Json>, k: string, p: string, min = 0, max = Infinity) => v.num(x[k], `${p}.${k}`, min, max);
  const str = (x: Record<string, Json>, k: string, p: string) => v.str(x[k], `${p}.${k}`);
  const slow = (x: Json, p: string): SlowConfig => {
    const s = v.obj(x, p);
    return { factor: num(s, 'factor', p, 0, 1), seconds: num(s, 'seconds', p) };
  };
  const sb = v.obj(o.snowball, 'snowball');
  const cb = v.obj(o.coal_bomb, 'coal_bomb');
  const cl = v.obj(cb.cloud, 'coal_bomb.cloud');
  const hh = v.obj(o.ho_ho_ho, 'ho_ho_ho');
  const hn = v.obj(hh.noise, 'ho_ho_ho.noise');
  const ui = v.obj(o.ui, 'ui');
  const tx = v.obj(o.text, 'text');
  const slot = <S extends 1 | 2 | 3>(x: Record<string, Json>, want: S, p: string): S => {
    if (x.slot !== want) v.fail(`${p}.slot`, `must be ${want}`);
    return want;
  };
  return {
    snowball: {
      slot: slot(sb, 1, 'snowball'), label: str(sb, 'label', 'snowball'), icon: str(sb, 'icon', 'snowball'), cooldown: num(sb, 'cooldown', 'snowball', 0.1),
      count: num(sb, 'count', 'snowball', 1, 9), fanDeg: num(sb, 'fanDeg', 'snowball', 0, 180), speed: num(sb, 'speed', 'snowball', 0.1),
      range: num(sb, 'range', 'snowball', 0.1), hitRadius: num(sb, 'hitRadius', 'snowball', 0.05), damage: num(sb, 'damage', 'snowball'),
      knockback: num(sb, 'knockback', 'snowball'), slow: slow(sb.slow, 'snowball.slow'), lensSeconds: num(sb, 'lensSeconds', 'snowball'),
      phoneSeconds: num(sb, 'phoneSeconds', 'snowball'), noiseRadius: num(sb, 'noiseRadius', 'snowball'),
    },
    coalBomb: {
      slot: slot(cb, 2, 'coal_bomb'), label: str(cb, 'label', 'coal_bomb'), icon: str(cb, 'icon', 'coal_bomb'), cooldown: num(cb, 'cooldown', 'coal_bomb', 0.1),
      lobDistance: num(cb, 'lobDistance', 'coal_bomb'), flightSeconds: num(cb, 'flightSeconds', 'coal_bomb', 0.05), arcHeight: num(cb, 'arcHeight', 'coal_bomb'),
      radius: num(cb, 'radius', 'coal_bomb', 0.1), damage: num(cb, 'damage', 'coal_bomb'), knockback: num(cb, 'knockback', 'coal_bomb'),
      slow: slow(cb.slow, 'coal_bomb.slow'),
      cloud: { radius: num(cl, 'radius', 'coal_bomb.cloud', 0.1), seconds: num(cl, 'seconds', 'coal_bomb.cloud', 0.1), fadeSeconds: num(cl, 'fadeSeconds', 'coal_bomb.cloud') },
      shake: num(cb, 'shake', 'coal_bomb'), noiseRadius: num(cb, 'noiseRadius', 'coal_bomb'),
    },
    hoHoHo: {
      slot: slot(hh, 3, 'ho_ho_ho'), label: str(hh, 'label', 'ho_ho_ho'), icon: str(hh, 'icon', 'ho_ho_ho'), cooldown: num(hh, 'cooldown', 'ho_ho_ho', 0.1),
      radius: num(hh, 'radius', 'ho_ho_ho', 0.1), stunSeconds: num(hh, 'stunSeconds', 'ho_ho_ho'), shake: num(hh, 'shake', 'ho_ho_ho'),
      noise: { radius: num(hn, 'radius', 'ho_ho_ho.noise'), awarenessBoost: num(hn, 'awarenessBoost', 'ho_ho_ho.noise', 0, 1) }, text: str(hh, 'text', 'ho_ho_ho'),
    },
    ui: { attackLabel: str(ui, 'attackLabel', 'ui'), dashLabel: str(ui, 'dashLabel', 'ui'), readyFlashSeconds: num(ui, 'readyFlashSeconds', 'ui', 0) },
    text: { mmph: str(tx, 'mmph', 'text'), noPhone: str(tx, 'noPhone', 'text') },
  };
}
