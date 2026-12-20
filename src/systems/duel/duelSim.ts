/**
 * The 1v1 duel as pure logic (no Three.js, no DOM): Santa's combo + abilities against one enemy's move list.
 * The scene feeds it Santa's body (from the Player entity), the frame's presses, and renders what it exposes;
 * every outcome (win / lose / escape) and every hit comes back as a DuelEvent.
 */
import type { AbilityId, AbilitiesConfig, CombatConfig } from '../combat/combatConfig';
import { Cooldowns } from '../combat/cooldowns';
import { EnemyCombat } from '../combat/enemyCombat';
import type { PlayerHealth } from '../combat/health';
import { inMeleeArc, MeleeCombo } from '../combat/melee';
import { Bombs, fanDirections, Snowballs } from '../combat/projectiles';
import { yawTo } from '../../world/sight';
import type { DuelEnemyDef, DuelsConfig, MoveDef } from './duelConfig';
import { DuelEnemyAi } from './enemyAi';

export interface SantaBody {
  x: number;
  z: number;
  facing: number;
  /** Dash i-frames. */
  invulnerable: boolean;
  impulse(vx: number, vz: number): void;
}

export type DuelOutcome = 'win' | 'lose' | 'escape';

export type DuelEvent =
  | { type: 'swing'; combo: number }
  | { type: 'hit'; target: 'enemy' | 'santa'; x: number; z: number; damage: number; kind: string; big: boolean }
  | { type: 'telegraph'; move: MoveDef }
  | { type: 'fire'; move: MoveDef }
  | { type: 'ability'; id: AbilityId }
  | { type: 'denied'; id: string }
  | { type: 'boom'; x: number; z: number }
  | { type: 'shout' }
  | { type: 'blind' }
  | { type: 'stun' }
  | { type: 'netted' }
  | { type: 'netBroken' }
  | { type: 'miss'; x: number; z: number }
  | { type: 'end'; outcome: DuelOutcome };

export interface DuelInput {
  attack: boolean;
  /** 1..3 pressed this frame, else 0. */
  ability: 0 | 1 | 2 | 3;
  escape: boolean;
  /** Any button / key press this frame (breaks a net). */
  mash: boolean;
}

export const NO_INPUT: DuelInput = { attack: false, ability: 0, escape: false, mash: false };

interface FormData {
  damage: number;
  kind: string;
  net: number;
  knockback: number;
}

const SANTA_R = 0.3;

export interface DuelSetup {
  cfg: DuelsConfig;
  def: DuelEnemyDef;
  combat: CombatConfig;
  abilities: AbilitiesConfig;
  santa: SantaBody;
  health: PlayerHealth;
  arena: { cx: number; cz: number; r: number };
  isSolid: (x: number, z: number) => boolean;
  rng: () => number;
}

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
  /** Seconds the scene should freeze everything for (melee hit-stop). */
  hitStop = 0;

  constructor(readonly o: DuelSetup) {
    const a = o.arena;
    // Facing each other across the arena, Santa on the near side.
    this.ai = new DuelEnemyAi(o.def, a.cx - o.cfg.arena.enemyStartDist, a.cz, a, o.rng);
    this.enemy = new EnemyCombat(o.def.hp, 0.15);
    this.melee = new MeleeCombo(o.combat.melee);
  }

  get escapeReady(): boolean {
    const t = this.o.cfg.timing;
    return !this.outcome && this.elapsed >= t.escapeAfterSeconds && this.o.health.hp > t.escapeCost;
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

    this.santaActs(dt, inp, ev);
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
      }
    }

    if (this.enemy.hp <= 0) this.finish('win', ev);
    else if (o.health.dead) this.finish('lose', ev);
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
    const hit = this.melee.update(dt);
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
    const ab = this.o.abilities, s = this.o.santa;
    const id: AbilityId = slot === 1 ? 'snowball' : slot === 2 ? 'coal_bomb' : 'ho_ho_ho';
    if (!this.cooldowns.ready(id)) {
      ev.push({ type: 'denied', id });
      return;
    }
    const cd = slot === 1 ? ab.snowball.cooldown : slot === 2 ? ab.coalBomb.cooldown : ab.hoHoHo.cooldown;
    this.cooldowns.start(id, cd);
    ev.push({ type: 'ability', id });
    const dx = this.ai.x - s.x, dz = this.ai.z - s.z, d = Math.hypot(dx, dz) || 1;
    if (slot === 1) {
      const c = ab.snowball;
      for (const dir of fanDirections(dx / d, dz / d, c.count, c.fanDeg)) this.shots.spawn(s.x + dir.x * 0.5, s.z + dir.z * 0.5, dir, c.speed, c.range);
    } else if (slot === 2) {
      this.bombs.lob(s.x, s.z, this.ai.x, this.ai.z, ab.coalBomb.flightSeconds, ab.coalBomb.arcHeight);
    } else {
      ev.push({ type: 'shout' });
      if (d <= ab.hoHoHo.radius + this.o.def.radius) {
        this.ai.stun(ab.hoHoHo.stunSeconds);
        ev.push({ type: 'stun' });
      }
    }
  }

  private hurtEnemy(dmg: number, dx: number, dz: number, knock: number, kind: string, ev: DuelEvent[], big = false): void {
    const l = Math.hypot(dx, dz) || 1;
    // Mid-attack enemies are armoured (no knockback), so a windup is never cancelled by a poke.
    const armoured = this.ai.state === 'windup' || this.ai.state === 'active';
    this.enemy.hit(dmg, armoured ? 0 : (dx / l) * knock, armoured ? 0 : (dz / l) * knock);
    ev.push({ type: 'hit', target: 'enemy', x: this.ai.x, z: this.ai.z, damage: dmg, kind, big });
  }

  /** Damage Santa unless dash i-frames / hit i-frames / god mode protect him. */
  private hurtSanta(dmg: number, fromX: number, fromZ: number, knock: number, kind: string, ev: DuelEvent[]): boolean {
    const s = this.o.santa;
    if (dmg <= 0) return false;
    if (!this.o.health.damage(dmg, s.invulnerable)) return false;
    const l = Math.hypot(s.x - fromX, s.z - fromZ) || 1;
    s.impulse(((s.x - fromX) / l) * knock, ((s.z - fromZ) / l) * knock);
    ev.push({ type: 'hit', target: 'santa', x: s.x, z: s.z, damage: dmg, kind, big: dmg >= 2 });
    return true;
  }

  // --- enemy ---
  private enemyActs(dt: number, ev: DuelEvent[]): void {
    const s = this.o.santa, ai = this.ai, o = this.o;
    const blind = this.blindLeft > 0;
    const events = ai.update(dt, { tx: s.x, tz: s.z, blind, speedMul: this.enemy.speedMul });
    for (const e of events) {
      if (e.type === 'telegraph') ev.push({ type: 'telegraph', move: e.move });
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

    // Contact for the active frames.
    const m = ai.move;
    if (ai.state !== 'active' || !m || ai.resolved) return;
    if (m.kind === 'swipe') {
      ai.resolved = true;
      if (blind) ev.push({ type: 'miss', x: ai.x, z: ai.z });
      else if (inMeleeArc(ai.x, ai.z, ai.facing, s.x, s.z, SANTA_R, m.reach, m.arcDeg)) this.hurtSanta(m.damage, ai.x, ai.z, m.knockback, 'swipe', ev);
    } else if (m.kind === 'charge' && !blind && Math.hypot(s.x - ai.x, s.z - ai.z) <= m.hitRadius + SANTA_R) {
      // A dash i-frame passes through harmlessly; the enemy keeps charging.
      if (!s.invulnerable) ai.resolved = true;
      this.hurtSanta(m.damage, ai.x - ai.dx, ai.z - ai.dz, m.knockback, 'charge', ev);
    }
  }
}
