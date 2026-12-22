/**
 * Shared enemy state machine. Pure logic: it reads a Perception (from detection) and the mover's
 * "arrived" flag, and writes intent: a goal to walk to, a pace, a point to look at, or a scan.
 *
 *   patrol ──(awareness ≥ suspiciousAt / noise)──▶ suspicious ──(spotted)──▶ engaged (per kind)
 *     ▲                                              │ timeout: peak ≥ investigateAt or noise
 *     │                                              ▼
 *   return ◀──(searchSeconds)── search ◀──(lost sight)── engaged
 *
 * "patrol" is the calm state for every movement style (waypoints, wander, standing guard).
 * Subclasses (one file per enemy kind) decide what "engaged" means: chase, film, or trigger.
 */
import type { Perception } from '../../world/detection';
import type { BrainTiming, EnemyMoves } from './enemyConfig';
import { IndoorSense, type IndoorConfig } from './indoorSearch';

export type EnemyState = 'patrol' | 'suspicious' | 'chase' | 'film' | 'search' | 'return' | 'cooldown' | 'inactive';
export type Pace = 'stop' | 'patrol' | 'search' | 'chase';
export type BrainEvent = 'suspicious' | 'spotted' | 'lost' | 'trigger' | 'dispatched' | 'despawn' | 'rearmed';

export interface Pt {
  x: number;
  z: number;
}

export interface BrainInput {
  dt: number;
  /** The mover reached the current goal (or gave up on it). */
  arrived: boolean;
  p: Perception;
  /** Where the enemy stands (indoor rules need it). */
  self?: Pt;
}

export interface BrainOptions {
  moves: EnemyMoves;
  timing: BrainTiming;
  home: Pt;
  /** Yaw to hold when standing still with nothing to look at. */
  facing: number;
  waypoints: Pt[];
  /** Wanderers: picks the next point to stroll to. */
  pickWander?: () => Pt;
  /** Hiding-spot manners (house parent only). */
  indoor?: IndoorConfig;
}

export abstract class EnemyBrain {
  state: EnemyState = 'patrol';
  goal: Pt | null = null;
  pace: Pace = 'stop';
  look: Pt | null = null;
  scan = false;
  /** Yaw to hold when idle (guards, cameras). */
  readonly idleYaw: number;
  readonly lastKnown: Pt = { x: 0, z: 0 };
  /** Seconds in the current state. */
  timer = 0;
  protected lost = 0;
  readonly indoor: IndoorSense | null;
  private peak = 0;
  private heard = false;
  private waiting = false;
  /** Times the pause at the current point was cut short. */
  private interrupted = 0;
  private wp = 0;
  private stimulus: Pt = { x: 0, z: 0 };
  private searchPt: Pt = { x: 0, z: 0 };
  private scanning = false;
  private events: BrainEvent[] = [];

  constructor(readonly o: BrainOptions) {
    this.idleYaw = o.facing;
    this.indoor = o.indoor ? new IndoorSense(o.indoor) : null;
    if (o.moves === 'responder') this.state = 'inactive';
    if (o.moves === 'wander' && o.pickWander) this.goal = o.pickWander();
  }

  /** Events since the last drain (spotted, lost, trigger…). */
  drain(): BrainEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  protected emit(e: BrainEvent): void {
    this.events.push(e);
  }

  protected enter(s: EnemyState): void {
    this.state = s;
    this.timer = 0;
    this.scan = false;
    this.look = null;
    this.goal = null;
    this.lost = 0;
  }

  /** Drop whatever it is doing and walk back to its post (phone knocked away, defeated trap rearm…). */
  standDown(): void {
    this.enter('return');
  }

  /** Send it to look around a point (camera-trap responder, map-edge reinforcements). */
  dispatch(x: number, z: number): void {
    this.startSearch({ x, z });
    if (this.indoor) this.indoor.dispatched = true;
    this.emit('dispatched');
  }

  update(inp: BrainInput): void {
    this.timer += inp.dt;
    const before = this.state;
    this.step(inp);
    // A transition writes the new state's intent (goal, pace, look) in the same frame.
    if (this.state !== before) this.step({ dt: 0, arrived: false, p: inp.p, self: inp.self });
    if (this.indoor && inp.self) this.giveSpace(this.indoor, inp, inp.self);
    inp.p.noise = null;
  }

  /** Standing beside the hiding spot Santa is in: move on to the pause point farthest from it. */
  private giveSpace(indoor: IndoorSense, inp: BrainInput, self: Pt): void {
    if (!indoor.lingering(inp.dt, self, this.pace === 'stop' && this.state !== 'chase')) return;
    this.waiting = false;
    this.wp = indoor.farthestPoint(this.o.waypoints);
    this.enter('return');
    this.step({ dt: 0, arrived: false, p: inp.p, self });
  }

  /** Indoor search, looking around ("Hmm…"). */
  get looking(): boolean {
    return this.indoor !== null && this.state === 'search' && this.scanning;
  }

  private step(inp: BrainInput): void {
    const p = inp.p;
    switch (this.state) {
      case 'inactive':
        break;
      case 'patrol':
      case 'return':
        if (this.react(p)) break;
        if (this.state === 'patrol') this.calm(inp);
        else this.returning(inp);
        break;
      case 'suspicious':
        this.suspicious(inp);
        break;
      case 'search':
        this.searching(inp);
        break;
      default:
        this.updateEngaged(inp);
    }
  }

  /** What spotting Santa does for this kind (chase / film / trigger). */
  protected abstract onSpot(p: Perception): void;
  /** Update for this kind's engaged states. */
  protected abstract updateEngaged(inp: BrainInput): void;

  /** Calm → suspicious / engaged. True if the state changed. */
  private react(p: Perception): boolean {
    const wasWaiting = this.state === 'patrol' && this.waiting;
    if (!this.notice(p)) return false;
    // Indoors a pause interrupted twice counts as done: otherwise a Santa who keeps peeking out pins the parent to one spot.
    if (wasWaiting && this.indoor && this.o.waypoints.length > 1 && ++this.interrupted >= 2) {
      this.interrupted = 0;
      this.waiting = false;
      this.wp = (this.wp + 1) % this.o.waypoints.length;
    }
    return true;
  }

  private notice(p: Perception): boolean {
    if (p.spotted && p.sees) {
      this.spot(p);
      return true;
    }
    if ((p.sees && p.awareness >= this.o.timing.suspiciousAt) || p.noise) {
      this.enter('suspicious');
      this.peak = p.awareness;
      this.heard = p.noise !== null;
      this.stimulus = p.noise && !p.sees ? { x: p.noise.x, z: p.noise.z } : { x: p.tx, z: p.tz };
      this.look = this.stimulus;
      this.emit('suspicious');
      return true;
    }
    return false;
  }

  private spot(p: Perception): void {
    this.lastKnown.x = p.tx;
    this.lastKnown.z = p.tz;
    this.onSpot(p);
  }

  private calm(inp: BrainInput): void {
    const o = this.o;
    if (o.moves === 'static' || (o.moves === 'patrol' && o.waypoints.length < 2)) {
      // Guards: walk back to the post, then hold the idle facing.
      const post = o.waypoints[0] ?? o.home;
      this.goal = o.moves === 'static' ? null : post;
      this.pace = 'patrol';
      return;
    }
    if (o.moves === 'responder') {
      this.enter('inactive');
      this.emit('despawn');
      return;
    }
    if (!this.waiting) {
      if (this.indoor && o.moves === 'patrol') this.wp = this.indoor.clearPoint(o.waypoints, this.wp);
      this.goal = o.moves === 'wander' ? (this.goal ?? o.pickWander?.() ?? o.home) : o.waypoints[this.wp]!;
      this.pace = 'patrol';
      this.scan = false;
      if (!inp.arrived) return;
      this.waiting = true;
      this.timer = 0;
    }
    this.goal = null;
    this.pace = 'stop';
    this.scan = o.timing.waitSeconds > 0;
    if (this.timer >= o.timing.waitSeconds) {
      this.waiting = false;
      this.interrupted = 0;
      this.scan = false;
      if (o.moves === 'wander') this.goal = o.pickWander?.() ?? o.home;
      else this.wp = (this.wp + 1) % o.waypoints.length;
    }
  }

  private returning(inp: BrainInput): void {
    const o = this.o;
    this.pace = 'patrol';
    this.goal = o.moves === 'patrol' && o.waypoints.length > 0 ? o.waypoints[this.wp]! : o.home;
    if (inp.arrived || o.moves === 'static') {
      this.enter('patrol');
      this.waiting = false;
      if (o.moves === 'wander') this.goal = o.pickWander?.() ?? o.home;
    }
  }

  private suspicious(inp: BrainInput): void {
    const p = inp.p, t = this.o.timing;
    this.pace = 'stop';
    this.goal = null;
    if (p.spotted && p.sees) return this.spot(p);
    if (p.sees) {
      this.stimulus = { x: p.tx, z: p.tz };
      this.peak = Math.max(this.peak, p.awareness);
    }
    if (p.noise) {
      this.stimulus = { x: p.noise.x, z: p.noise.z };
      this.heard = true;
    }
    this.look = this.stimulus;
    if (this.timer < t.suspiciousSeconds || p.sees) return;
    const canWalk = this.o.moves !== 'static';
    if (canWalk && (this.peak >= t.investigateAt || this.heard)) this.startSearch(this.stimulus);
    else this.enter('return');
  }

  protected startSearch(at: Pt): void {
    this.enter('search');
    this.searchPt = { x: at.x, z: at.z };
    this.scanning = false;
    if (this.indoor) {
      this.indoor.restartSearch();
      this.indoor.dispatched = false;
    }
  }

  private searching(inp: BrainInput): void {
    const p = inp.p;
    if (p.spotted && p.sees) return this.spot(p);
    if (p.sees || p.noise) {
      // A glimpse or a sound: walk over there instead.
      this.searchPt = p.sees ? { x: p.tx, z: p.tz } : { x: p.noise!.x, z: p.noise!.z };
      this.scanning = false;
      this.timer = 0;
      this.indoor?.restartSearch();
    }
    const limit = this.indoor?.search(inp.dt);
    if (!this.scanning) {
      this.goal = this.searchPt;
      this.pace = 'search';
      this.scan = false;
      const stopShort = this.indoor && inp.self && this.indoor.near(inp.self, this.indoor.cfg.standoff);
      if (!inp.arrived && !stopShort && !limit?.walkOver) return;
      this.scanning = true;
      this.timer = 0;
    }
    this.goal = null;
    this.pace = 'stop';
    this.scan = true;
    const look = this.indoor?.cfg.lookSeconds ?? this.o.timing.searchSeconds;
    if (this.timer >= look || limit?.timeUp) this.enter('return');
  }

  /** Shared by engaged states: track the target while visible, count time out of sight. */
  protected track(inp: BrainInput): void {
    const p = inp.p;
    if (p.sees) {
      this.lastKnown.x = p.tx;
      this.lastKnown.z = p.tz;
      this.lost = 0;
    } else this.lost += inp.dt;
  }

  /** For tests / debug. */
  get searchPoint(): Pt {
    return this.searchPt;
  }
}
