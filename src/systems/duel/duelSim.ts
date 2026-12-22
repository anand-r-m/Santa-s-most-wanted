/**
 * The 1v1 duel as pure logic (no Three.js, no DOM): Santa's combo + abilities against one enemy's move list.
 * The scene feeds it Santa's body (from the Player entity), the frame's presses, and renders what it exposes;
 * every outcome (win / lose / escape) and every hit comes back as a DuelEvent.
 */
import { abilityInfo, type AbilityId } from '../combat/combatConfig';
import { Cooldowns } from '../combat/cooldowns';
import { EnemyCombat } from '../combat/enemyCombat';
import { inMeleeArc, MeleeCombo } from '../combat/melee';
import { Bombs, fanDirections, Snowballs } from '../combat/projectiles';
import { yawTo } from '../../world/sight';
import type { DuelEvent, DuelInput, DuelOutcome, DuelSetup } from './duelTypes';
import { DuelEnemyAi } from './enemyAi';
import { BOSS_HOHOHO_STUN_SECONDS, bossPhaseForHp, KRAMPUS_BARKS, type BossPhase } from './krampusBoss';

export type { SantaBody, DuelOutcome, DuelEvent, DuelInput, DuelSetup } from './duelTypes';
import { NO_INPUT as NO_INPUT_ } from './duelTypes';
export const NO_INPUT = NO_INPUT_;

interface FormData {
  damage: number;
  kind: string;
  net: number;
  knockback: number;
}

const SANTA_R = 0.3;

export class DuelSim {
  readonly ai: DuelEnemyAi;
  readonly enemy: EnemyCombat;
  readonly melee: MeleeCombo;
  readonly cooldowns = new Cooldowns();
  readonly shots = new Snowballs();
  readonly forms = new Snowballs();
  readonly bombs = new Bombs();
  outcome: DuelOutcome | null = null;
  elapsed = 0;
  netLeft = 0;
  blindLeft = 0;
  /** Flashlight Glare: slows Santa's attacks for 1.5 s. */
  slowLeft = 0;
  /** Drone backup spotlight/net zone on the arena floor. */
  backupZone: { x: number; z: number; r: number; left: number; armLeft: number; hit: boolean; damage: number } | null = null;
  private comboStep = 0;
  private comboTimer = 0;
  /** Seconds the scene should freeze everything for (melee hit-stop). */
  hitStop = 0;
  /** Reindeer Charge in progress. */
  charge: { left: number; dx: number; dz: number; hit: boolean } | null = null;
  /** Gift Decoy on the floor. */
  decoy: { x: number; z: number; left: number } | null = null;
  /** Candy cane hook pulling the enemy in. */
  pull: { left: number } | null = null;
  /** Duels saved by Diplomatic Immunity (0 or 1 in practice). */
  savesUsed = 0;
  readonly isBoss: boolean;
  bossPhase: BossPhase = 1;
  bossInvulnLeft = 0;
  private hitBarkCooldown = 0;
  readonly loadout: AbilityId[];

  constructor(readonly o: DuelSetup) {
    const a = o.arena;
    this.isBoss = !!o.isBoss;
    // Facing each other across the arena, Santa on the near side.
    this.ai = new DuelEnemyAi(o.def, a.cx - o.cfg.arena.enemyStartDist, a.cz, a, o.rng);
    if (this.isBoss) this.ai.bossPhase = 1;
    this.enemy = new EnemyCombat(o.def.hp, 0.15);
    this.melee = new MeleeCombo(o.combat.melee);
    this.loadout = o.loadout ?? ['snowball', 'coal_bomb', 'ho_ho_ho'];
  }

  get escapeReady(): boolean {
    if (this.isBoss) return false;
    const t = this.o.cfg.timing;
    return !this.outcome && this.elapsed >= t.escapeAfterSeconds && this.o.health.hp > t.escapeCost;
  }

  /** Debug: jump Krampus directly to a phase (adjusts HP to that phase's ceiling). */
  setBossPhase(phase: BossPhase): void {
    if (!this.isBoss) return;
    this.bossPhase = phase;
    this.ai.bossPhase = phase;
    if (phase === 1) this.enemy.hp = this.enemy.maxHp;
    else if (phase === 2) this.enemy.hp = Math.floor(this.enemy.maxHp * 0.65);
    else this.enemy.hp = Math.floor(this.enemy.maxHp * 0.32);
    this.ai.stun(0.4);
  }

  /** Santa cannot move or act while netted. */
  get netted(): boolean {
    return this.netLeft > 0;
  }

  update(dt: number, inp: DuelInput): DuelEvent[] {
    const ev: DuelEvent[] = [];
    if (this.outcome) return ev;
    const o = this.o, s = o.santa;
    this.elapsed += dt;
    o.health.update(dt);
    this.cooldowns.update(dt);
    this.enemy.update(dt);
    this.blindLeft = Math.max(0, this.blindLeft - dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.bossInvulnLeft = Math.max(0, this.bossInvulnLeft - dt);
    this.hitBarkCooldown = Math.max(0, this.hitBarkCooldown - dt);
    if (this.backupZone) {
      const bz = this.backupZone;
      bz.armLeft = Math.max(0, bz.armLeft - dt);
      bz.left -= dt;
      if (!bz.hit && bz.armLeft <= 0 && Math.hypot(s.x - bz.x, s.z - bz.z) <= bz.r + SANTA_R && !s.invulnerable) {
        bz.hit = true;
        this.hurtSanta(bz.damage, bz.x, bz.z, 3, 'backup', ev); // the move's own damage (BUGS.md B15)
        this.netLeft = Math.max(this.netLeft, 0.9);
        ev.push({ type: 'netted' });
      }
      if (bz.left <= 0) this.backupZone = null;
    }

    this.santaActs(dt, inp, ev);
    this.abilityTick(dt, ev);
    this.enemyActs(dt, ev);

    // Projectiles.
    const ab = o.abilities;
    const enemyBox = [{ id: 'enemy', x: this.ai.x, z: this.ai.z, r: o.def.radius }];
    for (const end of this.shots.update(dt, o.isSolid, enemyBox, ab.snowball.hitRadius)) {
      if (end.hitId !== 'enemy') continue;
      this.hurtEnemy(ab.snowball.damage, end.ball.vx, end.ball.vz, ab.snowball.knockback, 'snowball', ev);
      this.enemy.slow(ab.snowball.slow.factor, ab.snowball.slow.seconds);
    }
    const santaBox = s.invulnerable ? [] : [{ id: 'santa', x: s.x, z: s.z, r: SANTA_R }];
    for (const end of this.forms.update(dt, o.isSolid, santaBox, 0)) {
      const d = end.ball.data as FormData | undefined;
      if (end.hitId !== 'santa' || !d) continue;
      if (d.net > 0) {
        // The net does no damage; it only sticks when Santa has no hit i-frames (a dash already let it pass).
        if (!o.health.invulnerable && !o.health.god) {
          this.netLeft = d.net;
          ev.push({ type: 'netted' });
        }
      } else this.hurtSanta(d.damage, end.ball.x - end.ball.vx, end.ball.z - end.ball.vz, d.knockback, d.kind, ev);
    }
    for (const b of this.bombs.update(dt)) {
      ev.push({ type: 'boom', x: b.x1, z: b.z1 });
      if (Math.hypot(this.ai.x - b.x1, this.ai.z - b.z1) <= ab.coalBomb.radius + o.def.radius) {
        this.hurtEnemy(ab.coalBomb.damage, this.ai.x - b.x1, this.ai.z - b.z1, ab.coalBomb.knockback, 'coal', ev, true);
        this.blindLeft = ab.coalBomb.blindSeconds;
        ev.push({ type: 'blind' });
        if (this.isBoss) ev.push({ type: 'bossBark', bark: KRAMPUS_BARKS.blinded });
      }
    }

    if (this.enemy.hp <= 0) this.finish('win', ev);
    else if (o.health.dead) {
      if (this.savesUsed < (o.saves ?? 0)) {
        // Diplomatic Immunity: not arrested; Santa slips away with one cookie.
        this.savesUsed++;
        o.health.hp = 1;
        ev.push({ type: 'saved' });
        this.finish('escape', ev);
      } else this.finish('lose', ev);
    }
    else if (inp.escape && this.escapeReady) {
      o.health.pay(o.cfg.timing.escapeCost);
      this.finish('escape', ev);
    }
    return ev;
  }

  private finish(outcome: DuelOutcome, ev: DuelEvent[]): void {
    this.outcome = outcome;
    this.shots.balls.length = 0;
    this.forms.balls.length = 0;
    ev.push({ type: 'end', outcome });
  }

  // --- Santa ---
  private santaActs(dt: number, inp: DuelInput, ev: DuelEvent[]): void {
    const s = this.o.santa, c = this.o.combat.melee;
    if (this.netLeft > 0) {
      if (inp.mash) this.netLeft -= this.o.cfg.timing.netMashSeconds;
      this.netLeft -= dt;
      this.melee.reset();
      if (this.netLeft <= 0) {
        this.netLeft = 0;
        ev.push({ type: 'netBroken' });
      }
      return;
    }
    if (inp.attack) this.melee.press();
    if (inp.ability) this.useAbility(inp.ability, ev);
    const hit = this.melee.update(this.slowLeft > 0 ? dt * 0.55 : dt);
    if (this.melee.takeStarted()) {
      // Assist: turn to the enemy if it is near, and lurch forward.
      const d = Math.hypot(this.ai.x - s.x, this.ai.z - s.z);
      if (d <= c.range + 1.4) s.facing = yawTo(s.x, s.z, this.ai.x, this.ai.z);
      s.impulse(Math.sin(s.facing) * c.step, Math.cos(s.facing) * c.step);
      ev.push({ type: 'swing', combo: this.melee.combo });
    }
    if (hit && inMeleeArc(s.x, s.z, s.facing, this.ai.x, this.ai.z, this.o.def.radius, c.range, c.arcDeg)) {
      const l = Math.hypot(this.ai.x - s.x, this.ai.z - s.z) || 1;
      this.hurtEnemy(hit.damage, (this.ai.x - s.x) / l, (this.ai.z - s.z) / l, hit.knockback, 'melee', ev, hit.combo === 3);
      this.hitStop = c.hitStopMs / 1000;
    }
  }

  private useAbility(slot: 1 | 2 | 3, ev: DuelEvent[]): void {
    const id = this.loadout[slot - 1];
    if (!id) return;
    const ab = this.o.abilities, s = this.o.santa;
    if (!this.cooldowns.ready(id)) {
      ev.push({ type: 'denied', id });
      return;
    }
    this.cooldowns.start(id, abilityInfo(ab, id).cooldown * (this.o.cooldownMul ?? 1));
    ev.push({ type: 'ability', id });
    const dx = this.ai.x - s.x, dz = this.ai.z - s.z, d = Math.hypot(dx, dz) || 1;
    switch (id) {
      case 'snowball': {
        const c = ab.snowball;
        for (const dir of fanDirections(dx / d, dz / d, c.count, c.fanDeg)) this.shots.spawn(s.x + dir.x * 0.5, s.z + dir.z * 0.5, dir, c.speed, c.range);
        break;
      }
      case 'coal_bomb':
        this.bombs.lob(s.x, s.z, this.ai.x, this.ai.z, ab.coalBomb.flightSeconds, ab.coalBomb.arcHeight);
        break;
      case 'ho_ho_ho':
        ev.push({ type: 'shout' });
        if (d <= ab.hoHoHo.radius + this.o.def.radius) {
          this.ai.stun(this.isBoss ? Math.min(ab.hoHoHo.stunSeconds, BOSS_HOHOHO_STUN_SECONDS) : ab.hoHoHo.stunSeconds);
          ev.push({ type: 'stun' });
        }
        break;
      case 'reindeer_charge': {
        const c = ab.reindeerCharge;
        s.facing = yawTo(s.x, s.z, this.ai.x, this.ai.z);
        this.charge = { left: c.distance / c.speed, dx: Math.sin(s.facing), dz: Math.cos(s.facing), hit: false };
        this.melee.reset();
        ev.push({ type: 'charge', x: s.x, z: s.z });
        break;
      }
      case 'gift_decoy': {
        const c = ab.giftDecoy;
        this.decoy = { x: s.x + Math.sin(s.facing) * c.dropDistance, z: s.z + Math.cos(s.facing) * c.dropDistance, left: c.lifeSeconds };
        ev.push({ type: 'decoy', x: this.decoy.x, z: this.decoy.z });
        break;
      }
      case 'candy_cane_hook': {
        const c = ab.candyCaneHook;
        if (d - this.o.def.radius > c.range) {
          ev.push({ type: 'miss', x: s.x, z: s.z });
          break;
        }
        const interrupted = this.ai.interrupt(c.interruptSeconds);
        this.pull = { left: 1.5 };
        this.hurtEnemy(c.damage, 0, 0, 0, 'hook', ev);
        ev.push({ type: 'hook', x: this.ai.x, z: this.ai.z, interrupted });
        break;
      }
    }
  }

  /** Charge, decoy and hook bookkeeping (runs after Santa's actions, before the enemy's). */
  private abilityTick(dt: number, ev: DuelEvent[]): void {
    const o = this.o, s = o.santa, ab = o.abilities, ai = this.ai;
    const ch = this.charge;
    if (ch) {
      const c = ab.reindeerCharge;
      s.drive?.(ch.dx * c.speed, ch.dz * c.speed);
      if (!ch.hit && Math.hypot(ai.x - s.x, ai.z - s.z) <= c.hitRadius + o.def.radius) {
        ch.hit = true;
        this.hurtEnemy(c.damage, ch.dx, ch.dz, c.knockback, 'charge', ev, true);
        if (ai.state === 'windup') ai.interrupt(0.6);
        this.hitStop = o.combat.melee.hitStopMs / 1000;
      }
      ch.left -= dt;
      if (ch.left <= 0) this.charge = null;
    }
    if (this.pull) {
      const c = ab.candyCaneHook;
      const d = Math.hypot(s.x - ai.x, s.z - ai.z);
      this.pull.left -= dt;
      if (d > c.pullTo + o.def.radius && this.pull.left > 0) {
        const k = Math.min(d - c.pullTo - o.def.radius, c.pullSpeed * dt) / (d || 1);
        ai.step((s.x - ai.x) * k, (s.z - ai.z) * k);
      } else this.pull = null;
    }
    if (this.decoy) {
      // The decoy stays while the enemy is still committed to it; otherwise it times out.
      if (!(ai.atDecoy && (ai.state === 'windup' || ai.state === 'active'))) this.decoy.left -= dt;
      if (this.decoy.left <= 0) this.decoy = null;
    }
  }

  private hurtEnemy(dmg: number, dx: number, dz: number, knock: number, kind: string, ev: DuelEvent[], big = false): void {
    if (this.isBoss && this.bossInvulnLeft > 0) return;
    const l = Math.hypot(dx, dz) || 1;
    // Mid-attack enemies are armoured (no knockback), so a windup is never cancelled by a poke.
    const armoured = this.ai.state === 'windup' || this.ai.state === 'active' || this.isBoss;
    this.enemy.hit(dmg, armoured ? 0 : (dx / l) * knock, armoured ? 0 : (dz / l) * knock);
    ev.push({ type: 'hit', target: 'enemy', x: this.ai.x, z: this.ai.z, damage: dmg, kind, big });
    if (this.isBoss && this.enemy.hp > 0) {
      const next = bossPhaseForHp(this.enemy.hp, this.enemy.maxHp);
      if (next > this.bossPhase) {
        this.bossPhase = next;
        this.ai.bossPhase = next;
        this.bossInvulnLeft = 0.9;
        this.ai.stun(0.9);
        ev.push({ type: 'bossPhase', phase: next, bark: next === 2 ? KRAMPUS_BARKS.phase2 : KRAMPUS_BARKS.phase3 });
      }
    }
  }

  /** Damage Santa unless dash i-frames / hit i-frames / god mode protect him. */
  private hurtSanta(dmg: number, fromX: number, fromZ: number, knock: number, kind: string, ev: DuelEvent[]): boolean {
    const s = this.o.santa;
    if (dmg <= 0 || this.charge) return false;
    if (!this.o.health.damage(dmg, s.invulnerable)) return false;
    const l = Math.hypot(s.x - fromX, s.z - fromZ) || 1;
    s.impulse(((s.x - fromX) / l) * knock, ((s.z - fromZ) / l) * knock);
    ev.push({ type: 'hit', target: 'santa', x: s.x, z: s.z, damage: dmg, kind, big: dmg >= 2 });
    if (this.isBoss && this.hitBarkCooldown <= 0) {
      this.hitBarkCooldown = 4.0;
      ev.push({ type: 'bossBark', bark: KRAMPUS_BARKS.hitSanta });
    }
    return true;
  }

  // --- enemy ---
  private enemyActs(dt: number, ev: DuelEvent[]): void {
    const s = this.o.santa, ai = this.ai, o = this.o;
    const blind = this.blindLeft > 0;
    const dec = this.decoy;
    const events = ai.update(dt, { tx: dec ? dec.x : s.x, tz: dec ? dec.z : s.z, blind, speedMul: this.enemy.speedMul, decoy: !!dec });
    for (const e of events) {
      if (e.type === 'telegraph') ev.push({ type: 'telegraph', move: e.move });
      else if (e.type === 'pillarStun') ev.push({ type: 'pillarStun', bark: KRAMPUS_BARKS.stunned });
      else if (e.type === 'fire') {
        ev.push({ type: 'fire', move: e.move });
        const m = e.move;
        const data: FormData = { damage: m.damage, kind: m.kind === 'net' ? 'net' : 'form', net: m.kind === 'net' ? m.netSeconds : 0, knockback: m.knockback };
        for (const d of e.dirs) this.forms.spawn(ai.x + d.x * 0.7, ai.z + d.z * 0.7, d, m.speed, m.range, data);
      }
    }
    // Knockback (never mid-attack).
    if (!(ai.state === 'windup' || ai.state === 'active')) {
      const k = this.enemy.takeKnock(dt);
      if (k) ai.step(k.dx, k.dz);
    }
    // Keep the fighters from standing inside each other.
    const d = Math.hypot(s.x - ai.x, s.z - ai.z);
    const min = o.def.radius + SANTA_R;
    if (d < min && d > 1e-4 && ai.state !== 'active') ai.step(-((s.x - ai.x) / d) * (min - d) * 0.5, -((s.z - ai.z) / d) * (min - d) * 0.5);

    // An attack picked against the Gift Decoy lands on the decoy (never on Santa) and leaves the enemy open.
    if (ai.state === 'active' && ai.atDecoy && this.decoy) {
      ev.push({ type: 'decoyHit', x: this.decoy.x, z: this.decoy.z });
      this.decoy = null;
      ai.atDecoy = false;
      ai.resolved = true;
      ai.punish(o.abilities.giftDecoy.punishSeconds);
    }

    // Contact for the active frames.
    const m = ai.move;
    if (ai.state !== 'active' || !m || ai.resolved) {
      // A stun / interrupt mid-combo must not leave the next combo half-done (BUGS.md B06).
      this.comboStep = 0;
      this.comboTimer = 0;
      return;
    }
    if (m.kind === 'swipe') {
      ai.resolved = true;
      if (blind) ev.push({ type: 'miss', x: ai.x, z: ai.z });
      else if (inMeleeArc(ai.x, ai.z, ai.facing, s.x, s.z, SANTA_R, m.reach, m.arcDeg)) this.hurtSanta(m.damage, ai.x, ai.z, m.knockback, 'swipe', ev);
    } else if (m.kind === 'glare') {
      ai.resolved = true;
      if (blind) ev.push({ type: 'miss', x: ai.x, z: ai.z });
      else if (inMeleeArc(ai.x, ai.z, ai.facing, s.x, s.z, SANTA_R, m.reach, m.arcDeg) && !s.invulnerable) {
        this.slowLeft = 1.5;
        ev.push({ type: 'glare' });
      }
    } else if (m.kind === 'combo') {
      this.comboTimer += dt;
      const f = m.active > 0 ? this.comboTimer / m.active : 1;
      if (this.comboStep === 0 && f >= 0.05) {
        this.comboStep = 1;
        if (!blind && inMeleeArc(ai.x, ai.z, ai.facing, s.x, s.z, SANTA_R, m.reach, m.arcDeg)) {
          this.hurtSanta(m.damage, ai.x, ai.z, m.knockback * 0.5, 'swipe', ev);
        }
      } else if (this.comboStep === 1 && f >= 0.55) {
        this.comboStep = 0;
        this.comboTimer = 0;
        ai.resolved = true;
        if (!blind && inMeleeArc(ai.x, ai.z, ai.facing, s.x, s.z, SANTA_R, m.reach, m.arcDeg)) {
          this.hurtSanta(m.damage, ai.x, ai.z, m.knockback, 'swipe', ev);
        }
      }
    } else if (m.kind === 'backup') {
      ai.resolved = true;
      if (!blind) {
        this.backupZone = { x: s.x, z: s.z, r: m.hitRadius, left: 3.4, armLeft: 0.75, hit: false, damage: m.damage };
        ev.push({ type: 'backupZone', x: s.x, z: s.z, r: m.hitRadius, seconds: 3.4 });
      }
    } else if (m.kind === 'charge' && !blind && Math.hypot(s.x - ai.x, s.z - ai.z) <= m.hitRadius + SANTA_R) {
      // A dash i-frame passes through harmlessly; the enemy keeps charging.
      if (!s.invulnerable) ai.resolved = true;
      this.hurtSanta(m.damage, ai.x - ai.dx, ai.z - ai.dz, m.knockback, 'charge', ev);
    }
  }
}
