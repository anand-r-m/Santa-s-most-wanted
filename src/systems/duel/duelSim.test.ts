import { describe, expect, it } from 'vitest';
import { parseEnemies } from '../../entities/enemies/enemyConfig';
import { parsePlayer } from '../../entities/playerConfig';
import { parseAbilities } from '../combat/combatConfig';
import { PlayerHealth } from '../combat/health';
import { parseDuels, duelFor } from './duelConfig';
import { DuelSim, NO_INPUT, type DuelEvent, type DuelInput, type SantaBody } from './duelSim';
import { catchAction, DuelLock } from './duelRules';
import duelsJson from '../../data/duels.json';
import enemiesJson from '../../data/enemies.json';
import playerJson from '../../data/player.json';
import abilitiesJson from '../../data/abilities.json';

const cfg = parseDuels(duelsJson);
const enemies = parseEnemies(enemiesJson);
const player = parsePlayer(playerJson);
const abilities = parseAbilities(abilitiesJson);
const C = 9; // arena centre
const arena = { cx: C, cz: C, r: cfg.arena.radius };

interface Rig { sim: DuelSim; santa: SantaBody & { impulses: number }; health: PlayerHealth }

function rig(duel = 'tax_agent', seed = 1, hp = 5): Rig {
  let s = seed;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const health = new PlayerHealth(hp, player.combat.invulnSeconds);
  const santa = { x: C + 2, z: C, facing: -Math.PI / 2, invulnerable: false, impulses: 0, impulse() { this.impulses++; } };
  const sim = new DuelSim({ cfg, def: duelFor(cfg, duel), combat: player.combat, abilities, santa, health, arena, isSolid: () => false, rng });
  return { sim, santa, health };
}

const input = (o: Partial<DuelInput>): DuelInput => ({ ...NO_INPUT, ...o });

/** Run until `until` is true (or `max` seconds). */
function run(r: Rig, max: number, until: () => boolean = () => false, inp: () => DuelInput = () => NO_INPUT, dt = 1 / 60): DuelEvent[] {
  const all: DuelEvent[] = [];
  for (let t = 0; t < max && !until(); t += dt) all.push(...r.sim.update(dt, inp()));
  return all;
}

describe('duels.json', () => {
  it('parses, with the tax agent (12 HP, 3 named moves) and the elite agent (20 HP, Net Launcher)', () => {
    const t = duelFor(cfg, 'tax_agent');
    expect(t.hp).toBe(12);
    expect(t.moves.map((m) => m.name)).toEqual(['Clipboard Swipe', 'Audit Lunge', 'Paperwork Barrage']);
    const e = duelFor(cfg, 'elite_agent');
    expect(e.hp).toBe(20);
    expect(e.moves.map((m) => m.name)).toContain('Net Launcher');
    expect(e.moves).toHaveLength(3);
  });
  it('every enemy type that duels has an entry, and every move telegraphs (windup > 0)', () => {
    for (const t of Object.values(enemies.types).filter((x) => x.duel)) expect(cfg.enemies[t.duel!], t.id).toBeDefined();
    for (const d of Object.values(cfg.enemies)) for (const m of d.moves) expect(m.windup, m.id).toBeGreaterThan(0.2);
  });
  it('rejects a move missing its kind-specific field, with a readable path', () => {
    const bad = structuredClone(duelsJson) as { enemies: { tax_agent: { moves: { reach?: number }[] } } };
    delete bad.enemies.tax_agent.moves[0]!.reach;
    expect(() => parseDuels(bad)).toThrow(/tax_agent\.moves\[0\]\.reach/);
  });
  it('has the arena themed for R1 with a fallback', () => {
    expect(cfg.arenas.r1_village).toBeDefined();
    expect(cfg.arenas.default).toBeDefined();
  });
});

describe('enemy pattern sequencing', () => {
  it('goes windup → active → recover → pause, with the data timings, and names the move', () => {
    const r2 = rig();
    const log: string[] = [];
    let last = '';
    for (let t = 0; t < 6; t += 1 / 60) {
      r2.santa.x = r2.sim.ai.x + 1; // stand point-blank (the i-frames are tested separately)
      r2.santa.z = r2.sim.ai.z;
      r2.health.refill();
      r2.sim.update(1 / 60, NO_INPUT);
      const st = r2.sim.ai.state;
      if (st !== last) log.push(st);
      last = st;
    }
    const i = log.indexOf('windup');
    expect(log.slice(i, i + 4)).toEqual(['windup', 'active', 'recover', 'pause']);
  });
  it('never attacks without a telegraph: every active phase is preceded by a windup of at least the move’s windup time', () => {
    for (const duel of ['tax_agent', 'elite_agent']) {
      const r = rig(duel, 7);
      let prev = r.sim.ai.state, windT = 0, ok = true, actives = 0;
      for (let t = 0; t < 120; t += 1 / 60) {
        // Santa wanders around so every distance band comes up.
        r.santa.x = C + Math.sin(t * 0.7) * 4;
        r.santa.z = C + Math.cos(t * 0.5) * 4;
        r.health.refill();
        r.sim.update(1 / 60, NO_INPUT);
        const ai = r.sim.ai;
        if (ai.state === 'windup') windT = ai.t;
        if (ai.state === 'active' && prev !== 'active') {
          actives++;
          if (prev !== 'windup' || windT < ai.move!.windup - 0.03) ok = false;
        }
        prev = ai.state;
      }
      expect(ok, duel).toBe(true);
      expect(actives, duel).toBeGreaterThan(5);
    }
  });
  it('picks only moves whose distance band fits (no Audit Lunge at point-blank)', () => {
    const r = rig();
    expect(r.sim.ai.candidates(1).map((m) => m.id)).toEqual(['clipboard_swipe']);
    expect(r.sim.ai.candidates(5).map((m) => m.id).sort()).toEqual(['audit_lunge', 'paperwork_barrage']);
  });
  it('has a recovery window after every move (the punish window)', () => {
    for (const d of Object.values(cfg.enemies)) for (const m of d.moves) expect(m.recover, m.id).toBeGreaterThanOrEqual(0.4);
  });
});

describe('i-frames vs telegraphed attacks', () => {
  /** Santa stands in the swipe's reach; the sim runs until the swipe lands (or the move ends). */
  function swipeAt(setup: (r: Rig) => void) {
    const r = rig('tax_agent', 3);
    r.sim.ai.x = C; r.sim.ai.z = C;
    r.santa.x = C + 1; r.santa.z = C;
    let swung = false;
    const evs: DuelEvent[] = [];
    for (let t = 0; t < 8 && !(swung && r.sim.ai.state === 'recover'); t += 1 / 60) {
      r.santa.x = C + 1; r.santa.z = C; // keep point-blank
      setup(r);
      evs.push(...r.sim.update(1 / 60, NO_INPUT));
      if (r.sim.ai.state === 'active' && r.sim.ai.move?.kind === 'swipe') swung = true;
    }
    return { r, evs };
  }
  it('a swipe that connects costs 1 cookie and knocks Santa back', () => {
    const { r, evs } = swipeAt(() => {});
    expect(r.health.hp).toBe(4);
    expect(evs.some((e) => e.type === 'hit' && e.target === 'santa' && e.kind === 'swipe')).toBe(true);
    expect(r.santa.impulses).toBeGreaterThan(0);
  });
  it('a dash (i-frames) through the active frames avoids all damage', () => {
    const { r } = swipeAt((q) => (q.santa.invulnerable = q.sim.ai.state === 'windup' || q.sim.ai.state === 'active'));
    expect(r.health.hp).toBe(5);
  });
  it('moving out of the telegraphed lane during the windup avoids the charge', () => {
    const r = rig('tax_agent', 5);
    r.sim.ai.x = C - 3; r.sim.ai.z = C;
    r.santa.x = C + 2; r.santa.z = C;
    let sidestepped = false;
    for (let t = 0; t < 10; t += 1 / 60) {
      const ai = r.sim.ai;
      if (ai.state === 'windup' && ai.move?.kind === 'charge' && !sidestepped) {
        r.santa.z = C + 4;
        sidestepped = true;
      }
      r.sim.update(1 / 60, NO_INPUT);
      if (sidestepped && ai.state === 'recover') break;
    }
    if (sidestepped) expect(r.health.hp).toBe(5);
  });
  it('post-hit i-frames stop a second hit inside 1.1 s', () => {
    const r = rig();
    expect(r.health.damage(1)).toBe(true);
    expect(r.health.damage(1)).toBe(false);
    r.health.update(player.combat.invulnSeconds + 0.01);
    expect(r.health.damage(1)).toBe(true);
  });
});

describe('Santa attacks', () => {
  it('a melee combo hits the enemy: 1, 1, 2 damage with the third knocking back harder', () => {
    const r = rig();
    r.sim.ai.x = C; r.sim.ai.z = C;
    r.santa.x = C + 1.2; r.santa.z = C;
    const hits: { damage: number }[] = [];
    let pressed = 0;
    for (let t = 0; t < 3 && hits.length < 3; t += 1 / 60) {
      r.sim.ai.x = C; r.sim.ai.z = C; // hold still: only the melee is being tested
      r.santa.x = C + 1.2;
      const press = pressed < 3 && (t === 0 || (t > 0.3 && Math.floor(t / 0.37) > pressed - 1));
      if (press) pressed++;
      for (const e of r.sim.update(1 / 60, input({ attack: press }))) if (e.type === 'hit' && e.target === 'enemy') hits.push(e);
      if (r.sim.ai.state === 'windup') r.sim.ai.state = 'pause';
    }
    expect(hits.map((h) => h.damage).slice(0, 3)).toEqual(player.combat.melee.damage);
  });
  it('snowballs deal 1 each, coal bomb 2 + blind, HO HO HO stuns', () => {
    const r = rig();
    r.santa.x = C + 3; r.santa.z = C;
    r.sim.ai.x = C - 1; r.sim.ai.z = C;
    const hp0 = r.sim.enemy.hp;
    run(r, 1.2, () => false, (() => { let first = true; return () => { const i = input({ ability: first ? 1 : 0 }); first = false; return i; }; })());
    expect(hp0 - r.sim.enemy.hp).toBeGreaterThanOrEqual(1);
    expect(hp0 - r.sim.enemy.hp).toBeLessThanOrEqual(abilities.snowball.count * abilities.snowball.damage);

    const r2 = rig();
    r2.santa.x = C + 3;
    r2.sim.ai.state = 'pause';
    let fired = false;
    const evs = run(r2, 1.5, () => false, () => (fired ? NO_INPUT : ((fired = true), input({ ability: 2 }))));
    expect(evs.some((e) => e.type === 'boom')).toBe(true);
    expect(evs.some((e) => e.type === 'blind')).toBe(true);
    expect(r2.sim.enemy.hp).toBeLessThan(12);

    const r3 = rig();
    r3.santa.x = C + 2;
    let shout = false;
    const evs3 = run(r3, 0.1, () => false, () => (shout ? NO_INPUT : ((shout = true), input({ ability: 3 }))));
    expect(evs3.some((e) => e.type === 'stun')).toBe(true);
    expect(r3.sim.ai.state).toBe('stunned');
  });
  it('abilities obey cooldowns (and report denied)', () => {
    const r = rig();
    r.santa.x = C + 6;
    r.sim.ai.state = 'stunned';
    r.sim.ai.stunLeft = 99;
    const first = r.sim.update(1 / 60, input({ ability: 1 }));
    expect(first.some((e) => e.type === 'ability')).toBe(true);
    expect(r.sim.cooldowns.remaining('snowball')).toBeCloseTo(abilities.snowball.cooldown, 1);
    const second = r.sim.update(1 / 60, input({ ability: 1 }));
    expect(second.some((e) => e.type === 'denied')).toBe(true);
  });
  it('a blinded enemy’s attacks miss', () => {
    const r = rig('tax_agent', 3);
    r.sim.blindLeft = 99;
    r.sim.ai.x = C; r.sim.ai.z = C;
    let hurt = false;
    for (let t = 0; t < 10; t += 1 / 60) {
      r.santa.x = C + 1;
      r.santa.z = C;
      r.sim.blindLeft = 99;
      for (const e of r.sim.update(1 / 60, NO_INPUT)) if (e.type === 'hit' && e.target === 'santa') hurt = true;
    }
    expect(hurt).toBe(false);
  });
  it('a stunned enemy does not attack for the whole stun', () => {
    const r = rig();
    r.santa.x = C + 1;
    r.sim.ai.stun(2.5);
    let attacked = false;
    run(r, 2.4, () => false, () => NO_INPUT).forEach((e) => (attacked ||= e.type === 'telegraph'));
    expect(attacked).toBe(false);
  });
});

describe('net', () => {
  it('a net sticks for 1.5 s, mashing breaks it early, and a dash dodges it', () => {
    const r = rig('elite_agent');
    const net = duelFor(cfg, 'elite_agent').moves.find((m) => m.kind === 'net')!;
    r.sim.forms.spawn(C + 1, C, { x: 0, z: 1 }, 0, 5, { damage: 0, kind: 'net', net: net.netSeconds, knockback: 0 });
    r.santa.x = C + 1; r.santa.z = C;
    r.sim.ai.stun(99);
    expect(r.sim.update(0.02, NO_INPUT).some((e) => e.type === 'netted')).toBe(true);
    expect(r.sim.netted).toBe(true);
    expect(r.sim.netLeft).toBeCloseTo(1.5, 1);
    r.sim.update(0.02, input({ mash: true, attack: true }));
    expect(r.sim.cooldowns.ready('snowball')).toBe(true);
    for (let i = 0; i < 3; i++) r.sim.update(0.02, input({ mash: true }));
    expect(r.sim.netLeft).toBeLessThan(0.5);
    // No acting while netted.
    expect(r.sim.update(0.02, input({ ability: 1 })).some((e) => e.type === 'ability')).toBe(false);

    const r2 = rig('elite_agent');
    r2.sim.ai.stun(99);
    r2.sim.forms.spawn(C + 1, C, { x: 0, z: 1 }, 0, 5, { damage: 0, kind: 'net', net: 1.5, knockback: 0 });
    r2.santa.x = C + 1; r2.santa.z = C; r2.santa.invulnerable = true;
    r2.sim.update(0.02, NO_INPUT);
    expect(r2.sim.netted).toBe(false);
  });
});

describe('outcomes', () => {
  it('win: enemy at 0 HP ends the duel as a win', () => {
    const r = rig();
    r.sim.enemy.hp = 1;
    r.santa.x = C + 3;
    r.sim.ai.stun(99);
    const evs = run(r, 2, () => r.sim.outcome !== null, (() => { let f = true; return () => { const i = input({ ability: f ? 1 : 0 }); f = false; return i; }; })());
    expect(r.sim.outcome).toBe('win');
    expect(evs.some((e) => e.type === 'end' && e.outcome === 'win')).toBe(true);
    expect(r.sim.update(0.1, NO_INPUT)).toEqual([]); // finished: nothing more happens
  });
  it('lose: Santa out of cookies ends the duel as a loss (→ arrest screen)', () => {
    const r = rig('tax_agent', 3, 1);
    r.sim.ai.x = C; r.sim.ai.z = C;
    run(r, 10, () => r.sim.outcome !== null, () => {
      r.santa.x = C + 1;
      r.santa.z = C;
      return NO_INPUT;
    });
    expect(r.sim.outcome).toBe('lose');
    expect(r.health.dead).toBe(true);
  });
  it('escape: not before 8 s, costs 1 cookie, never at the last cookie', () => {
    const r = rig();
    r.sim.ai.stun(99);
    r.sim.update(1, input({ escape: true }));
    expect(r.sim.outcome).toBeNull();
    expect(r.sim.escapeReady).toBe(false);
    run(r, 8, () => r.sim.escapeReady);
    expect(r.sim.escapeReady).toBe(true);
    r.sim.ai.stunLeft = 99;
    const evs = r.sim.update(0.02, input({ escape: true }));
    expect(r.sim.outcome).toBe('escape');
    expect(r.health.hp).toBe(5 - cfg.timing.escapeCost);
    expect(evs.some((e) => e.type === 'end' && e.outcome === 'escape')).toBe(true);

    const last = rig('tax_agent', 1, 1);
    last.sim.elapsed = 20;
    expect(last.sim.escapeReady).toBe(false);
  });
  it('the escape timings and rewards come from data', () => {
    expect(cfg.timing.escapeAfterSeconds).toBe(8);
    expect(cfg.timing.escapeGraceSeconds).toBe(3);
    expect(cfg.timing.escapeStunSeconds).toBe(4);
    expect(cfg.timing.winGraceSeconds).toBe(4);
    expect(cfg.timing.winWanted).toBe(1);
  });
});

describe('duel start trigger and single-duel lock', () => {
  const base = { arrests: false, duel: 'tax_agent', state: 'chase', stunned: false, wrapped: false };
  const near = { dist: 0.5, radius: 0.7, santaInvulnerable: false, santaHidden: false, duelRunning: false };
  it('a tax or elite agent catching Santa starts a duel, a parent still arrests', () => {
    expect(catchAction(base, near)).toBe('duel');
    expect(catchAction({ ...base, duel: 'elite_agent' }, near)).toBe('duel');
    expect(catchAction({ arrests: true, state: 'chase', stunned: false, wrapped: false }, near)).toBe('arrest');
  });
  it('nothing happens when not chasing, too far, stunned, wrapped, dashing or invisible', () => {
    for (const [e, o] of [
      [{ ...base, state: 'patrol' }, near], [base, { ...near, dist: 2 }], [{ ...base, stunned: true }, near], [{ ...base, wrapped: true }, near],
      [base, { ...near, santaInvulnerable: true }], [base, { ...near, santaHidden: true }],
    ] as const) expect(catchAction(e, o)).toBeNull();
  });
  it('only one duel at a time: a second catch is ignored while one runs', () => {
    expect(catchAction(base, { ...near, duelRunning: true })).toBeNull();
    const lock = new DuelLock();
    expect(lock.begin('tax_agent#1')).toBe(true);
    expect(lock.begin('tax_agent#2')).toBe(false);
    expect(lock.by).toBe('tax_agent#1');
    lock.end();
    expect(lock.begin('tax_agent#2')).toBe(true);
  });
  it('a stun mid Baton Combo resets the combo (the next one starts at swing 1)', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = rig('security_guard', seed, 50);
      r.santa.x = C + 1.2; // inside the combo's reach
      const priv = r.sim as unknown as { comboStep: number; comboTimer: number };
      run(r, 30, () => r.sim.ai.state === 'active' && r.sim.ai.move?.kind === 'combo' && priv.comboStep === 1);
      if (priv.comboStep !== 1) continue;
      r.sim.ai.stun(1);
      r.sim.update(1 / 60, NO_INPUT);
      expect(priv.comboStep).toBe(0);
      expect(priv.comboTimer).toBe(0);
      return;
    }
    throw new Error('the guard never reached swing 1 of a Baton Combo');
  });
});
