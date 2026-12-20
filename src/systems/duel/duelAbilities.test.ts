import { describe, expect, it } from 'vitest';
import { parseEnemies } from '../../entities/enemies/enemyConfig';
import { parsePlayer } from '../../entities/playerConfig';
import { parseAbilities, type AbilityId } from '../combat/combatConfig';
import { PlayerHealth } from '../combat/health';
import { parseDuels, duelFor } from './duelConfig';
import { DuelSim, NO_INPUT, type DuelEvent, type DuelInput } from './duelSim';
import duelsJson from '../../data/duels.json';
import enemiesJson from '../../data/enemies.json';
import playerJson from '../../data/player.json';
import abilitiesJson from '../../data/abilities.json';

const cfg = parseDuels(duelsJson);
void parseEnemies(enemiesJson);
const player = parsePlayer(playerJson);
const abilities = parseAbilities(abilitiesJson);
const C = 9;
const arena = { cx: C, cz: C, r: cfg.arena.radius };
const DT = 1 / 60;

function rig(loadout: AbilityId[], o: { saves?: number; cooldownMul?: number; hp?: number; seed?: number } = {}) {
  let s = o.seed ?? 1;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const health = new PlayerHealth(o.hp ?? 5, player.combat.invulnSeconds);
  const santa = {
    x: C + 3, z: C, facing: -Math.PI / 2, invulnerable: false, vx: 0, vz: 0,
    impulse() {}, drive(vx: number, vz: number) { this.vx = vx; this.vz = vz; },
  };
  const sim = new DuelSim({ cfg, def: duelFor(cfg, 'tax_agent'), combat: player.combat, abilities, santa, health, arena, isSolid: () => false, rng, loadout, saves: o.saves, cooldownMul: o.cooldownMul });
  /** Advance one frame; Santa moves with the velocity the sim drove him at. */
  const step = (inp: Partial<DuelInput> = {}): DuelEvent[] => {
    const ev = sim.update(DT, { ...NO_INPUT, ...inp });
    santa.x += santa.vx * DT;
    santa.z += santa.vz * DT;
    santa.vx = santa.vz = 0;
    return ev;
  };
  return { sim, santa, health, step };
}

describe('loadout + cooldowns', () => {
  it('slot keys fire the equipped ability, not a fixed one', () => {
    const r = rig(['gift_decoy', 'ho_ho_ho', 'snowball']);
    const ev = r.step({ ability: 1 });
    expect(ev.some((e) => e.type === 'ability' && e.id === 'gift_decoy')).toBe(true);
    expect(r.sim.cooldowns.remaining('gift_decoy')).toBeGreaterThan(0);
    expect(r.sim.cooldowns.remaining('snowball')).toBe(0);
  });
  it('the cooldown multiplier (Jingle Discount) shortens cooldowns', () => {
    const r = rig(['snowball', 'coal_bomb', 'ho_ho_ho'], { cooldownMul: 0.8 });
    r.sim.ai.stun(99);
    r.step({ ability: 1 });
    expect(r.sim.cooldowns.remaining('snowball')).toBeCloseTo(abilities.snowball.cooldown * 0.8, 1);
  });
});

describe('Reindeer Charge', () => {
  it('dashes through the enemy for 2 damage and is untouchable meanwhile', () => {
    const r = rig(['reindeer_charge', 'snowball', 'coal_bomb']);
    r.sim.ai.x = C; r.sim.ai.z = C;
    r.sim.ai.stun(99);
    const hp0 = r.sim.enemy.hp;
    const first = r.step({ ability: 1 });
    expect(first.some((e) => e.type === 'charge')).toBe(true);
    const x0 = r.santa.x;
    for (let i = 0; i < 40; i++) r.step();
    expect(r.santa.x).toBeLessThan(x0 - 2); // actually moved
    expect(hp0 - r.sim.enemy.hp).toBe(abilities.reindeerCharge.damage);
    // Hits only once per charge.
    expect(r.sim.enemy.hp).toBe(hp0 - 2);
  });
  it('i-frames: Santa takes no damage while charging', () => {
    const r = rig(['reindeer_charge', 'snowball', 'coal_bomb']);
    r.sim.ai.stun(99);
    r.step({ ability: 1 });
    expect(r.sim.charge).not.toBeNull();
    const before = r.health.hp;
    // @ts-expect-error private: exercised on purpose
    expect(r.sim.hurtSanta(2, 0, 0, 0, 'swipe', [])).toBe(false);
    expect(r.health.hp).toBe(before);
  });
});

describe('Gift Decoy', () => {
  it('the enemy’s next attack lands on the decoy, leaves it open longer, and the decoy is gone after', () => {
    const r = rig(['gift_decoy', 'snowball', 'coal_bomb'], { seed: 5, hp: 99 });
    r.sim.ai.x = C - 2; r.sim.ai.z = C;
    r.step({ ability: 1 });
    expect(r.sim.decoy).not.toBeNull();
    const evs: DuelEvent[] = [];
    for (let i = 0; i < 60 * 8 && !evs.some((e) => e.type === 'decoyHit'); i++) evs.push(...r.step());
    expect(evs.some((e) => e.type === 'decoyHit')).toBe(true);
    expect(r.sim.decoy).toBeNull();
    expect(r.sim.ai.recoverBonus).toBe(abilities.giftDecoy.punishSeconds);
    // A swipe or charge never hurt Santa on the way.
    expect(evs.some((e) => e.type === 'hit' && e.target === 'santa' && (e.kind === 'swipe' || e.kind === 'charge'))).toBe(false);
  });
  it('expires when the enemy never attacks it', () => {
    const r = rig(['gift_decoy', 'snowball', 'coal_bomb']);
    r.sim.ai.stun(99);
    r.step({ ability: 1 });
    for (let i = 0; i < 60 * (abilities.giftDecoy.lifeSeconds + 1); i++) {
      r.sim.ai.stun(99);
      r.step();
    }
    expect(r.sim.decoy).toBeNull();
  });
});

describe('Candy Cane Hook', () => {
  it('pulls the enemy in for 1 damage', () => {
    const r = rig(['candy_cane_hook', 'snowball', 'coal_bomb']);
    r.sim.ai.x = C - 3; r.sim.ai.z = C;
    r.sim.ai.stun(99);
    const hp0 = r.sim.enemy.hp, d0 = r.santa.x - r.sim.ai.x;
    r.step({ ability: 1 });
    for (let i = 0; i < 60; i++) {
      r.sim.ai.stun(99);
      r.step();
    }
    expect(hp0 - r.sim.enemy.hp).toBe(abilities.candyCaneHook.damage);
    expect(r.santa.x - r.sim.ai.x).toBeLessThan(d0 - 1);
  });
  it('cancels a wind-up', () => {
    const r = rig(['candy_cane_hook', 'snowball', 'coal_bomb'], { seed: 3, hp: 99 });
    let guard = 0;
    while (r.sim.ai.state !== 'windup' && guard++ < 60 * 10) r.step();
    expect(r.sim.ai.state).toBe('windup');
    r.santa.x = r.sim.ai.x + 3;
    r.santa.z = r.sim.ai.z;
    const ev = r.step({ ability: 1 });
    expect(ev.some((e) => e.type === 'hook' && e.interrupted)).toBe(true);
    expect(r.sim.ai.state).toBe('stunned');
  });
  it('misses out of range', () => {
    const r = rig(['candy_cane_hook', 'snowball', 'coal_bomb']);
    r.sim.ai.x = C - 6; r.sim.ai.z = C;
    r.santa.x = C + 6;
    const hp0 = r.sim.enemy.hp;
    r.step({ ability: 1 });
    expect(r.sim.enemy.hp).toBe(hp0);
  });
});

describe('Diplomatic Immunity (saves)', () => {
  it('turns a lost duel into an escape with 1 cookie, once', () => {
    const r = rig(['snowball', 'coal_bomb', 'ho_ho_ho'], { saves: 1 });
    r.health.hp = 0;
    const ev = r.step();
    expect(ev.some((e) => e.type === 'saved')).toBe(true);
    expect(r.sim.outcome).toBe('escape');
    expect(r.health.hp).toBe(1);
    expect(r.sim.savesUsed).toBe(1);
  });
  it('without saves a lost duel is a loss', () => {
    const r = rig(['snowball', 'coal_bomb', 'ho_ho_ho'], { saves: 0 });
    r.health.hp = 0;
    r.step();
    expect(r.sim.outcome).toBe('lose');
  });
});
