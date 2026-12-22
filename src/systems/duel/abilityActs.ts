/** Santa's ability buttons and their per-frame bookkeeping (charge, decoy, hook). Acts on a DuelSim. */
import { abilityInfo } from '../combat/combatConfig';
import { fanDirections } from '../combat/projectiles';
import { yawTo } from '../../world/sight';
import type { DuelSim } from './duelSim';
import type { DuelEvent } from './duelTypes';
import { BOSS_HOHOHO_STUN_SECONDS } from './krampusBoss';

export function useAbility(sim: DuelSim, slot: 1 | 2 | 3, ev: DuelEvent[]): void {
  const id = sim.loadout[slot - 1];
  if (!id) return;
  const ab = sim.o.abilities, s = sim.o.santa;
  if (!sim.cooldowns.ready(id)) {
    ev.push({ type: 'denied', id });
    return;
  }
  sim.cooldowns.start(id, abilityInfo(ab, id).cooldown * (sim.o.cooldownMul ?? 1));
  ev.push({ type: 'ability', id });
  const dx = sim.ai.x - s.x, dz = sim.ai.z - s.z, d = Math.hypot(dx, dz) || 1;
  switch (id) {
    case 'snowball': {
      const c = ab.snowball;
      for (const dir of fanDirections(dx / d, dz / d, c.count, c.fanDeg)) sim.shots.spawn(s.x + dir.x * 0.5, s.z + dir.z * 0.5, dir, c.speed, c.range);
      break;
    }
    case 'coal_bomb':
      sim.bombs.lob(s.x, s.z, sim.ai.x, sim.ai.z, ab.coalBomb.flightSeconds, ab.coalBomb.arcHeight);
      break;
    case 'ho_ho_ho':
      ev.push({ type: 'shout' });
      if (d <= ab.hoHoHo.radius + sim.o.def.radius) {
        sim.ai.stun(sim.isBoss ? Math.min(ab.hoHoHo.stunSeconds, BOSS_HOHOHO_STUN_SECONDS) : ab.hoHoHo.stunSeconds);
        ev.push({ type: 'stun' });
      }
      break;
    case 'reindeer_charge': {
      const c = ab.reindeerCharge;
      s.facing = yawTo(s.x, s.z, sim.ai.x, sim.ai.z);
      sim.charge = { left: c.distance / c.speed, dx: Math.sin(s.facing), dz: Math.cos(s.facing), hit: false };
      sim.melee.reset();
      ev.push({ type: 'charge', x: s.x, z: s.z });
      break;
    }
    case 'gift_decoy': {
      const c = ab.giftDecoy;
      sim.decoy = { x: s.x + Math.sin(s.facing) * c.dropDistance, z: s.z + Math.cos(s.facing) * c.dropDistance, left: c.lifeSeconds };
      ev.push({ type: 'decoy', x: sim.decoy.x, z: sim.decoy.z });
      break;
    }
    case 'candy_cane_hook': {
      const c = ab.candyCaneHook;
      if (d - sim.o.def.radius > c.range) {
        ev.push({ type: 'miss', x: s.x, z: s.z });
        break;
      }
      const interrupted = sim.ai.interrupt(c.interruptSeconds);
      sim.pull = { left: 1.5 };
      sim.hurtEnemy(c.damage, 0, 0, 0, 'hook', ev);
      ev.push({ type: 'hook', x: sim.ai.x, z: sim.ai.z, interrupted });
      break;
    }
  }
}

/** Charge, decoy and hook bookkeeping (runs after Santa's actions, before the enemy's). */
export function abilityTick(sim: DuelSim, dt: number, ev: DuelEvent[]): void {
  const o = sim.o, s = o.santa, ab = o.abilities, ai = sim.ai;
  const ch = sim.charge;
  if (ch) {
    const c = ab.reindeerCharge;
    s.drive?.(ch.dx * c.speed, ch.dz * c.speed);
    if (!ch.hit && Math.hypot(ai.x - s.x, ai.z - s.z) <= c.hitRadius + o.def.radius) {
      ch.hit = true;
      sim.hurtEnemy(c.damage, ch.dx, ch.dz, c.knockback, 'charge', ev, true);
      if (ai.state === 'windup') ai.interrupt(0.6);
      sim.hitStop = o.combat.melee.hitStopMs / 1000;
    }
    ch.left -= dt;
    if (ch.left <= 0) sim.charge = null;
  }
  if (sim.pull) {
    const c = ab.candyCaneHook;
    const d = Math.hypot(s.x - ai.x, s.z - ai.z);
    sim.pull.left -= dt;
    if (d > c.pullTo + o.def.radius && sim.pull.left > 0) {
      const k = Math.min(d - c.pullTo - o.def.radius, c.pullSpeed * dt) / (d || 1);
      ai.step((s.x - ai.x) * k, (s.z - ai.z) * k);
    } else sim.pull = null;
  }
  if (sim.decoy) {
    // The decoy stays while the enemy is still committed to it; otherwise it times out.
    if (!(ai.atDecoy && (ai.state === 'windup' || ai.state === 'active'))) sim.decoy.left -= dt;
    if (sim.decoy.left <= 0) sim.decoy = null;
  }
}
