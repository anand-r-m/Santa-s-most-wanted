import { describe, expect, it } from 'vitest';
import { Grid } from '../../world/grid';
import { DetectionSystem, makeWatcher, type WatcherConfig } from '../../world/detection';
import { lineOfSight } from '../../world/sight';
import { parseEnemies } from '../../entities/enemies/enemyConfig';
import { parsePlayer } from '../../entities/playerConfig';
import { EnemyCombat } from './enemyCombat';
import { Lunge } from './lunge';
import { PlayerHealth } from './health';
import { inMeleeArc, MeleeCombo } from './melee';
import { Cooldowns } from './cooldowns';
import { aimDirection, aimPoint, pickTarget } from './aim';
import { CloudField } from './clouds';
import { Bombs, fanDirections, inRadius, Snowballs } from './projectiles';
import { parseAbilities } from './combatConfig';
import enemiesJson from '../../data/enemies.json';
import playerJson from '../../data/player.json';
import abilitiesJson from '../../data/abilities.json';

const enemies = parseEnemies(enemiesJson);
const player = parsePlayer(playerJson);
const abilities = parseAbilities(abilitiesJson);
const melee = player.combat.melee;
const agent = enemies.types.tax_agent!;

describe('data', () => {
  it('abilities.json and player.json combat parse', () => {
    expect(abilities.snowball.count).toBe(3);
    expect(player.combat.hp).toBe(5);
    expect(agent.hp).toBe(3);
    expect(agent.arrests).toBe(false);
    expect(agent.attack?.windupSeconds).toBeCloseTo(0.5);
  });
  it('rejects a bad ability slot with a readable path', () => {
    const bad = structuredClone(abilitiesJson) as { snowball: { slot: number } };
    bad.snowball.slot = 2;
    expect(() => parseAbilities(bad)).toThrow(/snowball\.slot/);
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

describe('auto-aim', () => {
  const t = (id: string, x: number, z: number) => ({ id, x, z });
  const cfg = player.combat.aim;
  it('picks the nearest enemy inside the forward cone', () => {
    const got = pickTarget(0, 0, 0, [t('far', 0, 6), t('near', 1, 3), t('behind', 0, -1)], cfg);
    expect(got?.id).toBe('near');
  });
  it('ignores enemies out of range or outside the cone', () => {
    expect(pickTarget(0, 0, 0, [t('far', 0, 9), t('side', 5, 0)], cfg)).toBeNull();
  });
  it('falls back to the facing direction / a point ahead', () => {
    const d = aimDirection(0, 0, Math.PI / 2, null);
    expect(d.x).toBeCloseTo(1);
    expect(d.z).toBeCloseTo(0);
    expect(aimPoint(2, 2, 0, null, 4)).toEqual({ x: 2, z: 6 });
    expect(aimPoint(2, 2, 0, t('a', 5, 5), 4)).toEqual({ x: 5, z: 5 });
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
  it('a tax agent has 3 HP and is gift-wrapped on the third hit', () => {
    const c = new EnemyCombat(agent.hp);
    expect(c.hit(1, 1, 0)).toBe('hurt');
    expect(c.hurt).toBe(true);
    expect(c.hit(1)).toBe('hurt');
    expect(c.hit(1)).toBe('defeated');
    expect(c.wrapped).toBe(true);
    expect(c.hit(1)).toBe('ignored');
  });
  it('stun freezes, slow scales speed, knockback decays', () => {
    const c = new EnemyCombat(3);
    c.slow(0.5, 5);
    expect(c.speedMul).toBe(0.5);
    c.stun(2.5);
    expect(c.speedMul).toBe(0);
    c.update(2.6);
    expect(c.speedMul).toBe(0.5);
    c.hit(1, 6, 0);
    const k1 = c.takeKnock(0.05)!;
    const k2 = c.takeKnock(0.05)!;
    expect(k1.dx).toBeGreaterThan(k2.dx);
  });
  it('Santa never hurts kids, parents or camera traps (hp 0 → ignored, no stun, no slow)', () => {
    for (const id of ['youtuber_kid', 'parent', 'camera_dad', 'camera_trap']) {
      const t = enemies.types[id]!;
      expect(t.hp, id).toBe(0);
      const c = new EnemyCombat(t.hp);
      expect(c.hit(5, 1, 1)).toBe('ignored');
      c.stun(3);
      c.slow(0.1, 3);
      expect(c.hp).toBe(0);
      expect(c.speedMul).toBe(1);
      expect(c.hurt).toBe(false);
    }
  });
});

describe('lunge', () => {
  const lg = () => new Lunge(agent.attack!);
  it('winds up for ~0.5 s standing still, then dashes along the locked line, then recovers', () => {
    const l = lg();
    l.update(0.016, true, 0, 3);
    expect(l.phase).toBe('windup');
    for (let t = 0; t < 0.4; t += 0.016) l.update(0.016, true, 5, 0); // Santa moves: the lane stays locked
    expect(l.phase).toBe('windup');
    expect(l.vx).toBe(0);
    for (let t = 0; t < 0.15; t += 0.016) l.update(0.016, true, 5, 0);
    expect(l.phase).toBe('dash');
    expect(l.dz).toBeCloseTo(1);
    expect(l.vz).toBeGreaterThan(0);
    for (let t = 0; t < agent.attack!.dashSeconds + 0.05; t += 0.016) l.update(0.016, false, 0, 0);
    expect(l.phase).toBe('recover');
    expect(l.vz).toBe(0);
  });
  it('is interrupted by a stun / hit and then waits out its cooldown', () => {
    const l = lg();
    l.update(0.016, true, 0, 1);
    l.interrupt();
    expect(l.phase).toBe('idle');
    l.update(0.016, true, 0, 1);
    expect(l.phase).toBe('idle');
  });
});

describe('coal cloud blocks line of sight', () => {
  const grid = new Grid(30, 30);
  it('sight passes through open ground and stops at a cloud between watcher and Santa', () => {
    const f = new CloudField(grid);
    expect(lineOfSight(f, 5.5, 5.5, 15.5, 5.5)).toBe(true);
    f.add(10.5, 5.5, 2.4, 4);
    expect(lineOfSight(f, 5.5, 5.5, 15.5, 5.5)).toBe(false);
    expect(lineOfSight(f, 5.5, 12.5, 15.5, 12.5)).toBe(true); // a lane that misses the cloud
  });
  it('the cloud expires after its time', () => {
    const f = new CloudField(grid);
    f.add(10.5, 5.5, 2.4, 4);
    f.update(3.9);
    expect(lineOfSight(f, 5.5, 5.5, 15.5, 5.5)).toBe(false);
    f.update(0.2);
    expect(lineOfSight(f, 5.5, 5.5, 15.5, 5.5)).toBe(true);
  });
  it('a watcher cannot spot Santa through the dust, and hiding inside it works too', () => {
    const f = new CloudField(grid);
    const cfg: WatcherConfig = { vision: { range: 12, angleDeg: 90, nearRadius: 0 }, awareness: agent.awareness, hearing: { radius: 0 } };
    const det = new DetectionSystem(f, 10);
    const w = det.add(makeWatcher(cfg, { x: 5.5, z: 5.5, facing: Math.PI / 2 }));
    det.tick(0.1, { x: 15.5, z: 5.5, detectable: true });
    expect(w.perception.sees).toBe(true);
    f.add(10.5, 5.5, 2.4, 4);
    det.tick(0.1, { x: 15.5, z: 5.5, detectable: true });
    expect(w.perception.sees).toBe(false);
    det.tick(0.1, { x: 10.5, z: 5.5, detectable: true }); // standing inside
    expect(w.perception.sees).toBe(false);
  });
});

describe('HO HO HO noise', () => {
  it('every watcher that hears it gains +0.5 awareness (but is not spotted by it)', () => {
    const grid = new Grid(40, 40);
    const cfg: WatcherConfig = { vision: { range: 6, angleDeg: 60, nearRadius: 0 }, awareness: { ...agent.awareness, noiseBump: 0.1 }, hearing: { radius: 3 } };
    const det = new DetectionSystem(grid, 10);
    const near = det.add(makeWatcher(cfg, { x: 10, z: 10, facing: 0 }));
    const far = det.add(makeWatcher(cfg, { x: 35, z: 35, facing: 0 }));
    det.noise({ x: 10, z: 12, radius: abilities.hoHoHo.noise.radius, source: 'hohoho', boost: abilities.hoHoHo.noise.awarenessBoost });
    det.tick(0.1, { x: 0, z: 0, detectable: true });
    expect(near.perception.awareness).toBeGreaterThanOrEqual(0.45);
    expect(near.perception.spotted).toBe(false);
    expect(far.perception.awareness).toBe(0);
  });
});
