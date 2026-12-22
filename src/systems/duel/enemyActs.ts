/** The enemy's half of a duel frame: move sequencing, projectiles launched, contact and perfect dodges. */
import { inMeleeArc } from '../combat/melee';
import type { DuelSim } from './duelSim';
import type { DuelEvent, FormData } from './duelTypes';
import { KRAMPUS_BARKS } from './krampusBoss';

export const SANTA_R = 0.3;

/** Count a perfect dodge (dash i-frames only: hit i-frames mean the attack could not have hurt anyway). */
export function perfectDodge(sim: DuelSim, attack: number, wouldHit: (p: { x: number; z: number }) => boolean, ev: DuelEvent[]): void {
  const s = sim.o.santa;
  if (!s.invulnerable || sim.o.health.invulnerable || !sim.dodges.dodge(attack, s, wouldHit)) return;
  sim.spirit.gain('perfectDodge');
  ev.push({ type: 'perfect', x: s.x, z: s.z });
}

export function enemyActs(sim: DuelSim, dt: number, ev: DuelEvent[]): void {
  const s = sim.o.santa, ai = sim.ai, o = sim.o;
  const blind = sim.blindLeft > 0;
  const dec = sim.decoy;
  const events = ai.update(dt, { tx: dec ? dec.x : s.x, tz: dec ? dec.z : s.z, blind, speedMul: sim.enemy.speedMul, decoy: !!dec });
  for (const e of events) {
    if (e.type === 'telegraph') {
      sim.dodges.attack++;
      ev.push({ type: 'telegraph', move: e.move });
    }
    else if (e.type === 'pillarStun') ev.push({ type: 'pillarStun', bark: KRAMPUS_BARKS.stunned });
    else if (e.type === 'fire') {
      ev.push({ type: 'fire', move: e.move });
      const m = e.move;
      const data: FormData = { damage: m.damage, kind: m.kind === 'net' ? 'net' : 'form', net: m.kind === 'net' ? m.netSeconds : 0, knockback: m.knockback, attack: sim.dodges.attack };
      for (const d of e.dirs) sim.forms.spawn(ai.x + d.x * 0.7, ai.z + d.z * 0.7, d, m.speed, m.range, data);
    }
  }
  // Knockback (never mid-attack).
  if (!(ai.state === 'windup' || ai.state === 'active')) {
    const k = sim.enemy.takeKnock(dt);
    if (k) ai.step(k.dx, k.dz);
  }
  // Keep the fighters from standing inside each other.
  const d = Math.hypot(s.x - ai.x, s.z - ai.z);
  const min = o.def.radius + SANTA_R;
  if (d < min && d > 1e-4 && ai.state !== 'active') ai.step(-((s.x - ai.x) / d) * (min - d) * 0.5, -((s.z - ai.z) / d) * (min - d) * 0.5);

  // An attack picked against the Gift Decoy lands on the decoy (never on Santa) and leaves the enemy open.
  if (ai.state === 'active' && ai.atDecoy && sim.decoy) {
    ev.push({ type: 'decoyHit', x: sim.decoy.x, z: sim.decoy.z });
    sim.decoy = null;
    ai.atDecoy = false;
    ai.resolved = true;
    ai.punish(o.abilities.giftDecoy.punishSeconds);
  }

  // Contact for the active frames.
  const m = ai.move;
  if (ai.state !== 'active' || !m || ai.resolved) {
    // A stun / interrupt mid-combo must not leave the next combo half-done (BUGS.md B06).
    sim.comboStep = 0;
    sim.comboTimer = 0;
    return;
  }
  const inArc = (p: { x: number; z: number }) => inMeleeArc(ai.x, ai.z, ai.facing, p.x, p.z, SANTA_R, m.reach, m.arcDeg);
  if (!blind && (m.kind === 'swipe' || m.kind === 'glare' || m.kind === 'combo')) perfectDodge(sim, sim.dodges.attack, inArc, ev);
  if (m.kind === 'swipe') {
    ai.resolved = true;
    if (blind) ev.push({ type: 'miss', x: ai.x, z: ai.z });
    else if (inArc(s)) sim.hurtSanta(m.damage, ai.x, ai.z, m.knockback, 'swipe', ev);
  } else if (m.kind === 'glare') {
    ai.resolved = true;
    if (blind) ev.push({ type: 'miss', x: ai.x, z: ai.z });
    else if (inArc(s) && !s.invulnerable) {
      sim.slowLeft = 1.5;
      ev.push({ type: 'glare' });
    }
  } else if (m.kind === 'combo') {
    sim.comboTimer += dt;
    const f = m.active > 0 ? sim.comboTimer / m.active : 1;
    if (sim.comboStep === 0 && f >= 0.05) {
      sim.comboStep = 1;
      if (!blind && inArc(s)) {
        sim.hurtSanta(m.damage, ai.x, ai.z, m.knockback * 0.5, 'swipe', ev);
      }
    } else if (sim.comboStep === 1 && f >= 0.55) {
      sim.comboStep = 0;
      sim.comboTimer = 0;
      ai.resolved = true;
      if (!blind && inArc(s)) {
        sim.hurtSanta(m.damage, ai.x, ai.z, m.knockback, 'swipe', ev);
      }
    }
  } else if (m.kind === 'backup') {
    ai.resolved = true;
    if (!blind) {
      sim.backupZone = { x: s.x, z: s.z, r: m.hitRadius, left: 3.4, armLeft: 0.75, hit: false, damage: m.damage, attack: sim.dodges.attack };
      ev.push({ type: 'backupZone', x: s.x, z: s.z, r: m.hitRadius, seconds: 3.4 });
    }
  } else if (m.kind === 'charge' && !blind) {
    const touches = (p: { x: number; z: number }) => Math.hypot(p.x - ai.x, p.z - ai.z) <= m.hitRadius + SANTA_R;
    perfectDodge(sim, sim.dodges.attack, touches, ev);
    if (!touches(s)) return;
    // A dash i-frame passes through harmlessly; the enemy keeps charging.
    if (!s.invulnerable) ai.resolved = true;
    sim.hurtSanta(m.damage, ai.x - ai.dx, ai.z - ai.dz, m.knockback, 'charge', ev);
  }
}
