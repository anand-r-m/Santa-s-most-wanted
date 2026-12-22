import { describe, expect, it } from 'vitest';
import { parsePlayer } from '../../entities/playerConfig';
import { parseAbilities } from '../combat/combatConfig';
import { PlayerHealth } from '../combat/health';
import { parseDuels, duelFor } from './duelConfig';
import { DuelSim, NO_INPUT, type DuelEvent, type DuelSetup, type SantaBody } from './duelSim';
import duelsJson from '../../data/duels.json';
import playerJson from '../../data/player.json';
import abilitiesJson from '../../data/abilities.json';

const cfg = parseDuels(duelsJson);
const player = parsePlayer(playerJson);
const abilities = parseAbilities(abilitiesJson);
const C = 9;
const DT = 1 / 60;
const SUPER = { ...NO_INPUT, super: true };

function rig(duel = 'tax_agent', extra: Partial<DuelSetup> = {}) {
  const health = new PlayerHealth(5, player.combat.invulnSeconds);
  const santa: SantaBody = { x: C + 1, z: C, facing: -Math.PI / 2, invulnerable: false, impulse() {} };
  const sim = new DuelSim({
    cfg, def: duelFor(cfg, duel), combat: player.combat, abilities, santa, health, isBoss: duel === 'krampus',
    arena: { cx: C, cz: C, r: cfg.arena.radius }, isSolid: () => false, rng: () => 0.5, ...extra,
  });
  return { sim, santa, health };
}

type Rig = ReturnType<typeof rig>;

function play(r: Rig, seconds: number): DuelEvent[] {
  const all: DuelEvent[] = [];
  for (let t = 0; t < seconds; t += DT) all.push(...r.sim.update(DT, NO_INPUT));
  return all;
}

/** Step with Santa point-blank until the enemy's first attack is about to land. */
function untilWindupEnds(r: Rig): void {
  for (let i = 0; i < 600; i++) {
    r.santa.x = r.sim.ai.x + 1;
    r.santa.z = r.sim.ai.z;
    r.sim.update(DT, NO_INPUT);
    if (r.sim.ai.state === 'windup' && r.sim.ai.windupProgress > 0.9) return;
  }
  throw new Error('no windup');
}

const perfects = (ev: DuelEvent[]) => ev.filter((e) => e.type === 'perfect').length;

describe('spirit meter', () => {
  it('fills from hits and from being hurt, scaled for the boss', () => {
    for (const [duel, mul] of [['tax_agent', 1], ['krampus', cfg.spirit.bossGainMul]] as const) {
      const r = rig(duel);
      r.sim.hurtEnemy(1, 1, 0, 0, 'melee', []);
      expect(r.sim.spirit.value).toBeCloseTo(cfg.spirit.gain.hit * mul);
      r.sim.hurtSanta(1, 0, 0, 0, 'swipe', []);
      expect(r.sim.spirit.value).toBeCloseTo((cfg.spirit.gain.hit + cfg.spirit.gain.hurt) * mul);
    }
  });
  it('starts at the modifier value, multiplies every gain, and a new duel starts fresh', () => {
    const r = rig('tax_agent', { spiritStart: 0.5, spiritGain: 1.4 });
    expect(r.sim.spirit.value).toBe(0.5);
    r.sim.hurtEnemy(1, 1, 0, 0, 'melee', []);
    expect(r.sim.spirit.value).toBeCloseTo(0.5 + cfg.spirit.gain.hit * 1.4);
    expect(rig().sim.spirit.value).toBe(0);
  });
  it('is full after 1 / gain hits', () => {
    const r = rig('elite_agent');
    for (let i = 0; i < Math.ceil(1 / cfg.spirit.gain.hit); i++) r.sim.hurtEnemy(1, 1, 0, 0, 'melee', []);
    expect(r.sim.spirit.full).toBe(true);
  });
});

describe('perfect dodge', () => {
  it('counts once per attack, only with dash i-frames', () => {
    const r = rig();
    untilWindupEnds(r);
    r.santa.invulnerable = true;
    const ev = play(r, 0.3);
    expect(perfects(ev)).toBe(1);
    expect(r.sim.spirit.value).toBeCloseTo(cfg.spirit.gain.perfectDodge);
    expect(r.health.hp).toBe(5);
  });
  it('does not count under hit i-frames', () => {
    const r = rig();
    untilWindupEnds(r);
    r.health.damage(1);
    expect(perfects(play(r, 0.3))).toBe(0);
    expect(r.sim.spirit.value).toBe(0);
  });
  it('counts dashing out of where the attack lands', () => {
    const r = rig();
    untilWindupEnds(r);
    r.sim.update(DT, NO_INPUT);
    r.santa.invulnerable = true;
    r.santa.x += 6;
    expect(perfects(play(r, 0.3))).toBe(1);
  });
});

describe('Reindeer Stampede', () => {
  const full = (duel = 'tax_agent') => rig(duel, { spiritStart: 1 });

  it('does nothing until the meter is full', () => {
    const r = rig();
    r.sim.update(DT, SUPER);
    expect(r.sim.stampede).toBeNull();
  });
  it('takes 40% of a normal enemy’s max HP, stuns it, and empties the meter', () => {
    const r = full();
    r.sim.update(DT, SUPER);
    expect(r.sim.spirit.value).toBe(0);
    play(r, cfg.spirit.cinematicSeconds);
    expect(r.sim.enemy.hp).toBe(12 - Math.round(12 * 0.4));
    expect(r.sim.stampede).toBeNull();
    expect(r.sim.ai.state).toBe('stunned');
    expect(r.sim.spirit.value).toBe(0);
  });
  it('takes 20% of the boss’s max HP, even while he is phase-invulnerable', () => {
    const r = full('krampus');
    r.sim.bossInvulnLeft = 5;
    r.sim.update(DT, SUPER);
    play(r, cfg.spirit.cinematicSeconds);
    expect(r.sim.enemy.hp).toBe(60 - 12);
  });
  it('still fires a boss phase change', () => {
    const r = full('krampus');
    r.sim.enemy.hp = 45;
    r.sim.update(DT, SUPER);
    const ev = play(r, cfg.spirit.cinematicSeconds);
    expect(ev.some((e) => e.type === 'bossPhase')).toBe(true);
    expect(r.sim.bossPhase).toBe(2);
    expect(r.sim.ai.state).toBe('stunned');
  });
  it('wins when it kills, and cannot be used after the duel is over', () => {
    const r = full();
    r.sim.enemy.hp = 2;
    r.sim.update(DT, SUPER);
    const ev = play(r, cfg.spirit.cinematicSeconds);
    expect(ev.some((e) => e.type === 'end' && e.outcome === 'win')).toBe(true);
    r.sim.spirit.value = 1;
    expect(r.sim.update(DT, SUPER)).toEqual([]);
    expect(r.sim.spirit.value).toBe(1);
  });
  it('keeps Santa safe: attacks freeze and projectiles vanish', () => {
    const r = full();
    untilWindupEnds(r);
    r.sim.forms.spawn(r.santa.x, r.santa.z, { x: 1, z: 0 }, 1, 10, { damage: 3, kind: 'form', net: 0, knockback: 0, attack: 99 });
    r.sim.update(DT, SUPER);
    play(r, cfg.spirit.cinematicSeconds - DT * 2);
    expect(r.health.hp).toBe(5);
    expect(r.sim.forms.balls).toHaveLength(0);
  });
  it('breaks a net', () => {
    const r = full();
    r.sim.netLeft = 2;
    const ev = r.sim.update(DT, SUPER);
    expect(ev.some((e) => e.type === 'netBroken')).toBe(true);
    expect(r.sim.netted).toBe(false);
  });
});
