/**
 * The 1v1 duel as pure logic (no Three.js, no DOM): Santa's combo + abilities against one enemy's move list.
 * The scene feeds it Santa's body (from the Player entity), the frame's presses, and renders what it exposes;
 * every outcome (win / lose / escape) and every hit comes back as a DuelEvent.
 */
import type { AbilityId } from '../combat/combatConfig';
import { Cooldowns } from '../combat/cooldowns';
import { EnemyCombat } from '../combat/enemyCombat';
import { inMeleeArc, MeleeCombo } from '../combat/melee';
import { Bombs, Snowballs } from '../combat/projectiles';
import { yawTo } from '../../world/sight';
import { abilityTick, useAbility } from './abilityActs';
import type { DuelEvent, DuelInput, DuelOutcome, DuelSetup, FormData } from './duelTypes';
import { enemyActs, perfectDodge, SANTA_R } from './enemyActs';
import { DodgeTracker, SpiritMeter, startStampede, stampedeTick, type StampedeState } from './spirit';
import { DuelEnemyAi } from './enemyAi';
import { bossPhaseForHp, KRAMPUS_BARKS, type BossPhase } from './krampusBoss';

export type { SantaBody, DuelOutcome, DuelEvent, DuelInput, DuelSetup } from './duelTypes';
import { NO_INPUT as NO_INPUT_ } from './duelTypes';
export const NO_INPUT = NO_INPUT_;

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
  backupZone: { x: number; z: number; r: number; left: number; armLeft: number; hit: boolean; damage: number; attack: number } | null = null;
  comboStep = 0;
  comboTimer = 0;
  readonly spirit: SpiritMeter;
  readonly dodges = new DodgeTracker();
  /** Reindeer Stampede cinematic in progress: the duel is frozen and Santa untouchable. */
  stampede: StampedeState | null = null;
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
    this.spirit = new SpiritMeter(o.cfg.spirit, this.isBoss, o.spiritStart, o.spiritGain);
    this.melee = new MeleeCombo(o.combat.melee);
    this.loadout = o.loadout ?? ['snowball', 'coal_bomb', 'ho_ho_ho'];
  }

  get escapeReady(): boolean {
    if (this.isBoss || this.stampede) return false;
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
    if (inp.super) startStampede(this, ev);
    if (this.stampede) {
      stampedeTick(this, dt, ev);
      if (this.enemy.hp <= 0) this.finish('win', ev);
      return ev;
    }
    this.elapsed += dt;
    this.dodges.track(s.x, s.z, s.invulnerable);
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
      if (!bz.hit && bz.armLeft <= 0) perfectDodge(this, bz.attack, (p) => Math.hypot(p.x - bz.x, p.z - bz.z) <= bz.r + SANTA_R, ev);
      if (!bz.hit && bz.armLeft <= 0 && Math.hypot(s.x - bz.x, s.z - bz.z) <= bz.r + SANTA_R && !s.invulnerable) {
        bz.hit = true;
        this.hurtSanta(bz.damage, bz.x, bz.z, 3, 'backup', ev); // the move's own damage (BUGS.md B15)
        this.netLeft = Math.max(this.netLeft, 0.9);
        ev.push({ type: 'netted' });
      }
      if (bz.left <= 0) this.backupZone = null;
    }

    this.santaActs(dt, inp, ev);
    abilityTick(this, dt, ev);
    enemyActs(this, dt, ev);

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
    // Dashing through a projectile that is on him (or where he dashed from).
    for (const ball of this.forms.balls) {
      const d = ball.data as FormData | undefined;
      if (d) perfectDodge(this, d.attack, (p) => Math.hypot(p.x - ball.x, p.z - ball.z) <= SANTA_R, ev);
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
    if (inp.ability) useAbility(this, inp.ability, ev);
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

  hurtEnemy(dmg: number, dx: number, dz: number, knock: number, kind: string, ev: DuelEvent[], big = false): void {
    if (this.isBoss && this.bossInvulnLeft > 0) return;
    const l = Math.hypot(dx, dz) || 1;
    // Mid-attack enemies are armoured (no knockback), so a windup is never cancelled by a poke.
    const armoured = this.ai.state === 'windup' || this.ai.state === 'active' || this.isBoss;
    this.enemy.hit(dmg, armoured ? 0 : (dx / l) * knock, armoured ? 0 : (dz / l) * knock);
    ev.push({ type: 'hit', target: 'enemy', x: this.ai.x, z: this.ai.z, damage: dmg, kind, big });
    if (kind !== 'stampede') this.spirit.gain('hit');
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
  hurtSanta(dmg: number, fromX: number, fromZ: number, knock: number, kind: string, ev: DuelEvent[]): boolean {
    const s = this.o.santa;
    if (dmg <= 0 || this.charge) return false;
    if (!this.o.health.damage(dmg, s.invulnerable)) return false;
    this.spirit.gain('hurt');
    const l = Math.hypot(s.x - fromX, s.z - fromZ) || 1;
    s.impulse(((s.x - fromX) / l) * knock, ((s.z - fromZ) / l) * knock);
    ev.push({ type: 'hit', target: 'santa', x: s.x, z: s.z, damage: dmg, kind, big: dmg >= 2 });
    if (this.isBoss && this.hitBarkCooldown <= 0) {
      this.hitBarkCooldown = 4.0;
      ev.push({ type: 'bossBark', bark: KRAMPUS_BARKS.hitSanta });
    }
    return true;
  }

}
