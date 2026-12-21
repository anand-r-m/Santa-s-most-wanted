/**
 * A duelling enemy's move sequencing. Pure state machine:
 *
 *   pause (walks up, faces Santa) → windup (TELEGRAPH, locked line) → active → recover (the punish window) → pause …
 *   stunned (HO HO HO!) interrupts anything and drops straight back to a short pause.
 *
 * Every move is data (data/duels.json): it never attacks without a windup, and picks only moves whose distance band fits.
 */
import { angleDiff, yawTo } from '../../world/sight';
import type { DuelEnemyDef, MoveDef } from './duelConfig';
import { effectiveWindup, movesForPhase, PILLAR_STUN_SECONDS, type BossPhase } from './krampusBoss';

export type AiState = 'pause' | 'windup' | 'active' | 'recover' | 'stunned';

export type AiEvent =
  | { type: 'telegraph'; move: MoveDef }
  | { type: 'active'; move: MoveDef }
  /** Projectiles to launch now (volley / net): directions (unit) from the enemy. */
  | { type: 'fire'; move: MoveDef; dirs: { x: number; z: number }[] }
  | { type: 'recover'; move: MoveDef }
  | { type: 'pillarStun' };

export interface AiWorld {
  /** Santa. */
  tx: number;
  tz: number;
  /** Attacks are aimed off-target and deal no damage (coal bomb). */
  blind: boolean;
  /** Walking-speed multiplier (slowed by snowballs). */
  speedMul: number;
  /** tx/tz is a Gift Decoy, not Santa: the next move picked is aimed at it and cannot hurt Santa. */
  decoy?: boolean;
}

export class DuelEnemyAi {
  state: AiState = 'pause';
  move: MoveDef | null = null;
  /** Seconds in the current state. */
  t = 0;
  facing = 0;
  /** Locked attack direction (unit). */
  dx = 0;
  dz = 1;
  /** This move's contact has already been resolved (swipe/charge hit once). */
  resolved = false;
  stunLeft = 0;
  /** The current move was picked against a decoy: it hits the decoy, never Santa. */
  atDecoy = false;
  /** Extra seconds added to the current recover (the decoy's punish window). */
  recoverBonus = 0;
  /** When set (Krampus boss), filters moves & adjusts windups by phase and enables pillar-stun. */
  bossPhase: BossPhase | null = null;
  private pauseLeft: number;
  private last: string | null = null;

  constructor(readonly def: DuelEnemyDef, public x: number, public z: number, private bound: { cx: number; cz: number; r: number }, private rng: () => number) {
    this.pauseLeft = this.rollPause();
  }

  private rollPause(): number {
    const [a, b] = this.def.pauseSeconds;
    return a + (b - a) * this.rng();
  }

  /** 0..1 through the windup (telegraph fill). */
  get windupProgress(): number {
    if (this.state !== 'windup' || !this.move) return 0;
    const dur = this.bossPhase ? effectiveWindup(this.move, this.bossPhase) : this.move.windup;
    return Math.min(1, this.t / dur);
  }

  /** Is it in a recover / stunned state: free hits. */
  get vulnerable(): boolean {
    return this.state === 'recover' || this.state === 'stunned';
  }

  /** Moves whose distance band fits (exported for tests). */
  candidates(dist: number): MoveDef[] {
    const pool = this.bossPhase ? movesForPhase(this.def.moves, this.bossPhase) : this.def.moves;
    return pool.filter((m) => dist >= m.minDist && dist <= m.maxDist);
  }

  stun(seconds: number): void {
    this.state = 'stunned';
    this.stunLeft = seconds;
    this.move = null;
    this.atDecoy = false;
    this.recoverBonus = 0;
    this.t = 0;
  }

  /** Cancel a wind-up (candy cane hook): the enemy is left open for `seconds`. */
  interrupt(seconds: number): boolean {
    if (this.state !== 'windup') return false;
    this.stun(seconds);
    return true;
  }

  /** The attack hit a decoy instead: stay in recover longer. */
  punish(seconds: number): void {
    this.recoverBonus = seconds;
  }

  update(dt: number, w: AiWorld): AiEvent[] {
    const out: AiEvent[] = [];
    this.t += dt;
    const dist = Math.hypot(w.tx - this.x, w.tz - this.z);
    switch (this.state) {
      case 'stunned':
        this.stunLeft -= dt;
        if (this.stunLeft <= 0) this.toPause(0.3);
        break;
      case 'pause':
        this.faceToward(dt, w.tx, w.tz);
        if (dist > this.def.closeIn) this.walk(dt, w, 1);
        this.pauseLeft -= dt;
        if (this.pauseLeft <= 0) this.pick(dist, w, out);
        break;
      case 'windup': {
        const m = this.move!;
        const wDur = this.bossPhase ? effectiveWindup(m, this.bossPhase) : m.windup;
        // Swipes keep tracking Santa for the first part of the windup, then lock; everything else locks at the start.
        if (m.kind === 'swipe' && this.t < wDur * 0.6) this.faceToward(dt, w.tx, w.tz);
        if (this.t >= wDur) {
          this.state = 'active';
          this.t = 0;
          this.resolved = false;
          out.push({ type: 'active', move: m });
          if (m.kind === 'volley' || m.kind === 'net') {
            out.push({ type: 'fire', move: m, dirs: this.fan(m) });
            this.resolved = true;
          }
        }
        break;
      }
      case 'active': {
        const m = this.move!;
        if (m.kind === 'charge') {
          this.step(this.dx * m.speed * dt, this.dz * m.speed * dt);
          if (this.bossPhase !== null) {
            const distFromCenter = Math.hypot(this.x - this.bound.cx, this.z - this.bound.cz);
            if (distFromCenter >= this.bound.r - this.def.radius - 0.15 && this.t > 0.1) {
              this.stun(PILLAR_STUN_SECONDS);
              out.push({ type: 'pillarStun' });
              break;
            }
          }
        }
        if (this.t >= m.active) {
          this.state = 'recover';
          this.t = 0;
          out.push({ type: 'recover', move: m });
        }
        break;
      }
      case 'recover':
        if (this.t >= this.move!.recover + this.recoverBonus) this.toPause(this.rollPause());
        break;
    }
    return out;
  }

  private toPause(secs: number): void {
    this.state = 'pause';
    this.t = 0;
    this.pauseLeft = secs;
    this.move = null;
    this.atDecoy = false;
    this.recoverBonus = 0;
  }

  private pick(dist: number, w: AiWorld, out: AiEvent[]): void {
    let c = this.candidates(dist);
    if (c.length > 1) c = c.filter((m) => m.id !== this.last);
    if (c.length === 0) {
      this.pauseLeft = 0.1; // too far / too close for everything: keep closing in
      return;
    }
    let roll = this.rng() * c.reduce((s, m) => s + m.weight, 0);
    let m = c[c.length - 1]!;
    for (const k of c) {
      roll -= k.weight;
      if (roll <= 0) {
        m = k;
        break;
      }
    }
    this.move = m;
    this.atDecoy = !!w.decoy;
    this.last = m.id;
    this.state = 'windup';
    this.t = 0;
    let yaw = yawTo(this.x, this.z, w.tx, w.tz);
    // Blind: the line is thrown well off to one side, so the attack visibly whiffs.
    if (w.blind) yaw += (this.rng() < 0.5 ? -1 : 1) * (0.9 + this.rng() * 0.5);
    this.facing = yaw;
    this.dx = Math.sin(yaw);
    this.dz = Math.cos(yaw);
    out.push({ type: 'telegraph', move: m });
  }

  private fan(m: MoveDef): { x: number; z: number }[] {
    const n = Math.max(1, m.count);
    const base = Math.atan2(this.dx, this.dz);
    const out: { x: number; z: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * ((m.fanDeg * Math.PI) / 180));
      out.push({ x: Math.sin(a), z: Math.cos(a) });
    }
    return out;
  }

  private faceToward(dt: number, tx: number, tz: number): void {
    const d = angleDiff(yawTo(this.x, this.z, tx, tz), this.facing);
    const step = 9 * dt;
    this.facing += Math.abs(d) <= step ? d : Math.sign(d) * step;
  }

  private walk(dt: number, w: AiWorld, mul: number): void {
    const d = Math.hypot(w.tx - this.x, w.tz - this.z) || 1;
    const s = this.def.walkSpeed * w.speedMul * mul * dt;
    this.step(((w.tx - this.x) / d) * s, ((w.tz - this.z) / d) * s);
  }

  /** Move, staying inside the arena circle. */
  step(mx: number, mz: number): void {
    const b = this.bound;
    let x = this.x + mx, z = this.z + mz;
    const lim = b.r - this.def.radius;
    const d = Math.hypot(x - b.cx, z - b.cz);
    if (d > lim) {
      x = b.cx + ((x - b.cx) / d) * lim;
      z = b.cz + ((z - b.cz) / d) * lim;
    }
    this.x = x;
    this.z = z;
  }
}
