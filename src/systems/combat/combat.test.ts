import { describe, expect, it } from 'vitest';
import { parseEnemies } from '../../entities/enemies/enemyConfig';
import { parsePlayer } from '../../entities/playerConfig';
import { EnemyCombat } from './enemyCombat';
import { PlayerHealth } from './health';
import { inMeleeArc, MeleeCombo } from './melee';
import { Cooldowns } from './cooldowns';
import { Bombs, fanDirections, inRadius, Snowballs } from './projectiles';
import { parseAbilities } from './combatConfig';
import enemiesJson from '../../data/enemies.json';
import playerJson from '../../data/player.json';
import abilitiesJson from '../../data/abilities.json';

const enemies = parseEnemies(enemiesJson);
const player = parsePlayer(playerJson);
const abilities = parseAbilities(abilitiesJson);
const melee = player.combat.melee;

describe('data', () => {
  it('abilities.json and player.json combat parse', () => {
    expect(abilities.snowball.count).toBe(3);
    expect(player.combat.hp).toBe(5);
    expect(player.combat.melee.damage).toHaveLength(3);
    expect(player.combat.melee.hitStopMs).toBe(60);
  });
  it('rejects a bad ability value with a readable path', () => {
    const bad = structuredClone(abilitiesJson) as unknown as { snowball: { count: number } };
    bad.snowball.count = 0;
    expect(() => parseAbilities(bad)).toThrow(/snowball\.count/);
  });
  it('tax and elite agents start duels instead of arresting; parents still arrest', () => {
    expect(enemies.types.tax_agent!.duel).toBe('tax_agent');
    expect(enemies.types.tax_agent!.arrests).toBe(false);
    expect(enemies.types.elite_agent!.duel).toBe('elite_agent');
    expect(enemies.types.parent!.arrests).toBe(true);
    expect(enemies.types.parent!.duel).toBeUndefined();
  });
});

describe('player health', () => {
  it('takes damage, then is invulnerable until the i-frames end', () => {
    const h = new PlayerHealth(5, 1);
    expect(h.damage(1)).toBe(true);
    expect(h.hp).toBe(4);
    expect(h.damage(1)).toBe(false); // i-frames
    h.update(0.5);
    expect(h.damage(1)).toBe(false);
    h.update(0.6);
    expect(h.damage(1)).toBe(true);
    expect(h.hp).toBe(3);
  });
  it('dash i-frames and god mode block damage', () => {
    const h = new PlayerHealth(5, 1);
    expect(h.damage(1, true)).toBe(false);
    h.god = true;
    expect(h.damage(1)).toBe(false);
    expect(h.hp).toBe(5);
  });
  it('heals up to the maximum', () => {
    const h = new PlayerHealth(5, 0);
    h.damage(2);
    expect(h.heal(1)).toBe(1);
    expect(h.heal(5)).toBe(1);
    expect(h.hp).toBe(5);
  });
  it('0 cookies = dead (the arrest trigger) and nothing hurts after that', () => {
    const h = new PlayerHealth(5, 0);
    for (let i = 0; i < 5; i++) {
      expect(h.dead).toBe(false);
      h.damage(1);
    }
    expect(h.dead).toBe(true);
    expect(h.damage(1)).toBe(false);
  });
});

describe('melee combo', () => {
  const swingFor = (m: MeleeCombo, secs: number, step = 1 / 60) => {
    const hits: number[] = [];
    for (let t = 0; t < secs; t += step) {
      const h = m.update(step);
      if (h) hits.push(h.combo);
    }
    return hits;
  };
  it('lands one hit per swing, partway through', () => {
    const m = new MeleeCombo(melee);
    m.press();
    expect(m.update(melee.seconds * melee.hitAt - 0.01)).toBeNull();
    expect(m.update(0.02)?.combo).toBe(1);
    expect(m.update(0.05)).toBeNull();
  });
  it('chains 1 → 2 → 3 when pressed in the window, and the third hits harder', () => {
    const m = new MeleeCombo(melee);
    const hits: { combo: number; knockback: number }[] = [];
    m.press();
    for (let i = 0; i < 3; i++) {
      for (let t = 0; t < melee.seconds + 0.02; t += 1 / 60) {
        const h = m.update(1 / 60);
        if (h) hits.push(h);
      }
      m.press();
    }
    expect(hits.map((h) => h.combo).slice(0, 3)).toEqual([1, 2, 3]);
    expect(hits[2]!.knockback).toBeGreaterThan(hits[0]!.knockback);
  });
  it('resets to step 1 when the window is missed', () => {
    const m = new MeleeCombo(melee);
    m.press();
    swingFor(m, melee.seconds + melee.comboWindow + 0.2);
    m.press();
    expect(swingFor(m, melee.seconds)[0]).toBe(1);
  });
  it('buffered presses during a swing chain without a gap', () => {
    const m = new MeleeCombo(melee);
    m.press();
    m.update(0.05);
    m.press();
    expect(swingFor(m, melee.seconds * 2)).toEqual([1, 2]);
  });
  it('the arc hits in front, not behind', () => {
    expect(inMeleeArc(0, 0, 0, 0, 1.2, 0.3, melee.range, melee.arcDeg)).toBe(true);
    expect(inMeleeArc(0, 0, 0, 0, -1.2, 0.3, melee.range, melee.arcDeg)).toBe(false);
    expect(inMeleeArc(0, 0, 0, 0, 4, 0.3, melee.range, melee.arcDeg)).toBe(false);
  });
});

describe('cooldowns', () => {
  it('start, tick down, become ready', () => {
    const c = new Cooldowns();
    expect(c.ready('snowball')).toBe(true);
    c.start('snowball', 4);
    expect(c.ready('snowball')).toBe(false);
    c.update(3);
    expect(c.remaining('snowball')).toBeCloseTo(1);
    expect(c.fraction('snowball')).toBeCloseTo(0.25);
    c.update(1.5);
    expect(c.ready('snowball')).toBe(true);
    c.start('coal_bomb', 8);
    c.refill();
    expect(c.ready('coal_bomb')).toBe(true);
  });
  it('ability cooldown values come from data (snowball ~4 s, coal ~8 s, HO HO HO ~12 s)', () => {
    expect([abilities.snowball.cooldown, abilities.coalBomb.cooldown, abilities.hoHoHo.cooldown]).toEqual([4, 8, 12]);
  });
});

describe('projectiles', () => {
  it('a volley fans out symmetrically', () => {
    const d = fanDirections(0, 1, 3, 20);
    expect(d).toHaveLength(3);
    expect(d[1]!.x).toBeCloseTo(0);
    expect(d[0]!.x).toBeCloseTo(-d[2]!.x);
  });
  it('a snowball hits the first target in its path and stops at walls', () => {
    const s = new Snowballs();
    s.spawn(0, 0, { x: 0, z: 1 }, 14, 9);
    let ends = s.update(0.2, () => false, [{ id: 'a', x: 0, z: 2.5, r: 0.3 }], 0.3);
    expect(ends).toHaveLength(1);
    expect(ends[0]!.hitId).toBe('a');
    s.spawn(0, 0, { x: 0, z: 1 }, 14, 9);
    ends = s.update(0.5, (_x, z) => z >= 3, [], 0.3);
    expect(ends[0]!.hitId).toBeNull();
  });
  it('a bomb lands after its flight time; the blast reaches enemies within the radius', () => {
    const b = new Bombs();
    b.lob(0, 0, 0, 4, 0.6, 2);
    expect(b.update(0.5)).toHaveLength(0);
    expect(b.update(0.2)).toHaveLength(1);
    const hits = inRadius(0, 4, abilities.coalBomb.radius, [{ id: 'in', x: 1, z: 4, r: 0.3 }, { id: 'out', x: 0, z: 9, r: 0.3 }]);
    expect(hits.map((h) => h.id)).toEqual(['in']);
  });
});

describe('enemy health', () => {
  it('takes hits, flashes, and is defeated at 0', () => {
    const c = new EnemyCombat(3);
    expect(c.hit(1, 1, 0)).toBe('hurt');
    expect(c.flash).toBe(1);
    expect(c.hit(1)).toBe('hurt');
    expect(c.hit(1)).toBe('defeated');
    expect(c.wrapped).toBe(true);
    expect(c.hit(1)).toBe('ignored');
  });
  it('slow scales speed and knockback decays', () => {
    const c = new EnemyCombat(3);
    c.slow(0.5, 1);
    expect(c.speedMul).toBe(0.5);
    c.update(1.1);
    expect(c.speedMul).toBe(1);
    c.hit(1, 6, 0);
    const k1 = c.takeKnock(0.05)!;
    const k2 = c.takeKnock(0.05)!;
    expect(k1.dx).toBeGreaterThan(k2.dx);
  });
});
