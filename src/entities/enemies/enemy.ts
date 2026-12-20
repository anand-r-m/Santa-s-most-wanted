import type * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { Grid } from '../../world/grid';
import { NO_MODS, makeWatcher, type Watcher } from '../../world/detection';
import { angleDiff, yawTo } from '../../world/sight';
import { findPath } from '../../world/pathfinding';
import { moveAndCollide } from '../../world/collision';
import type { SightGrid } from '../../world/sight';
import { HitFlash } from '../../render/hitFlash';
import { EnemyCombat } from '../../systems/combat/enemyCombat';
import { Lunge } from '../../systems/combat/lunge';
import { VisionConeMesh } from '../../render/visionCone';
import { animWeights } from '../playerMotion';
import type { EnemiesConfig, EnemyType } from './enemyConfig';
import { EnemyBrain, type BrainEvent, type BrainOptions, type Pt } from './brain';
import { ChaserBrain } from './taxAgent';
import { StreamerBrain } from './youtuberKid';
import { TrapBrain } from './cameraTrap';
import { Mover } from './mover';

export function createBrain(type: EnemyType, o: BrainOptions): EnemyBrain {
  switch (type.kind) {
    case 'chaser': return new ChaserBrain(o);
    case 'streamer': return new StreamerBrain(o);
    case 'trap': return new TrapBrain(o, type.rearmSeconds);
  }
}

export interface EnemySetup {
  id: string;
  type: EnemyType;
  x: number;
  z: number;
  /** Degrees. */
  facing: number;
  waypoints: Pt[];
  /** Camera traps: id of the responder enemy they send out. */
  responderId?: string;
  rng: () => number;
}

const ALERT = new Set(['suspicious', 'search', 'chase', 'film']);

/**
 * One enemy in the world: model + animation, Mover (A* + collision), brain (FSM), detection watcher
 * and its ground cone. The stealth loop owns the list and the DetectionSystem; enemies never import each other.
 */
export class Enemy {
  readonly brain: EnemyBrain;
  readonly watcher: Watcher;
  readonly model: ModelInstance;
  readonly cone: VisionConeMesh;
  readonly mover: Mover;
  readonly root: THREE.Object3D;
  facing: number;
  readonly combat: EnemyCombat;
  /** Telegraphed attack (tax agents); null for enemies that arrest on touch or never fight. */
  readonly lunge: Lunge | null;
  /** Phone knocked away / lens covered: it cannot see for a while. */
  disabled: { kind: 'phone' | 'lens'; left: number } | null = null;
  /** The gift-wrapped present that replaces the model once defeated. */
  wrapRoot: THREE.Object3D | null = null;
  private wrapT = 0;
  private mmphT = 0;
  private mmph = false;
  private flashFx: HitFlash;
  private scanBase = 0;
  private wasScanning = false;

  constructor(readonly s: EnemySetup, private grid: Grid, private assets: AssetRegistry, private cfg: EnemiesConfig, sight: SightGrid = grid) {
    const t = s.type;
    this.facing = (s.facing * Math.PI) / 180;
    this.mover = new Mover(grid, s.x, s.z, t.radius, t.repathSeconds);
    const home = { x: s.x, z: s.z };
    this.brain = createBrain(t, {
      moves: t.moves,
      timing: t.timing,
      home,
      facing: this.facing,
      waypoints: s.waypoints,
      pickWander: () => this.pickWander(home),
    });
    this.watcher = makeWatcher({ vision: t.vision, awareness: t.awareness, hearing: t.hearing }, { x: s.x, z: s.z, facing: this.facing });
    this.model = assets.create(t.model);
    this.root = this.model.root;
    if (t.modelScale !== 1) this.root.scale.multiplyScalar(t.modelScale);
    this.model.blend({ idle: 1 });
    this.cone = new VisionConeMesh(sight, cfg.cone);
    this.combat = new EnemyCombat(t.hp, t.hurtFlashSeconds);
    this.lunge = t.attack ? new Lunge(t.attack) : null;
    this.flashFx = new HitFlash(this.root);
    this.syncActive();
    this.place();
  }

  get id(): string { return this.s.id; }
  get type(): EnemyType { return this.s.type; }
  get x(): number { return this.mover.x; }
  get z(): number { return this.mover.z; }
  get state(): EnemyBrain['state'] { return this.brain.state; }
  get active(): boolean { return !this.combat.wrapped && this.brain.state !== 'inactive'; }
  get wrapped(): boolean { return this.combat.wrapped; }
  /** Santa's cane / snowballs can hurt it. */
  get hittable(): boolean { return this.active && this.combat.hittable; }
  /** True once after each "mmph!" of a wrapped enemy. */
  takeMmph(): boolean {
    const m = this.mmph;
    this.mmph = false;
    return m;
  }

  /** Hit it: damage + knockback (a direction and speed). Returns 'defeated' when it is gift-wrapped. */
  hurt(damage: number, dirX: number, dirZ: number, knock: number) {
    const r = this.combat.hit(damage, dirX * knock, dirZ * knock);
    if (r === 'defeated') this.wrap();
    else if (r === 'hurt') this.lunge?.interrupt();
    return r;
  }

  /** Knock the phone away / cover the lens for `seconds`. */
  disable(kind: 'phone' | 'lens', seconds: number): void {
    this.disabled = { kind, left: seconds };
    if (kind === 'phone') this.brain.standDown();
    this.watcher.awareness.reset();
    this.watcher.enabled = false;
  }

  /** Pop into a gift-wrapped present that stays for the rest of the region. */
  private wrap(): void {
    const w = this.cfg.wrap;
    this.lunge?.interrupt();
    this.watcher.enabled = false;
    this.watcher.awareness.reset();
    this.root.visible = false;
    this.cone.visible = false;
    this.disabled = null;
    const g = this.assets.create(w.model).root;
    g.position.set(this.mover.x, 0, this.mover.z);
    g.scale.setScalar(0.001);
    this.root.parent?.add(g);
    this.wrapRoot = g;
    this.wrapT = 0;
    this.mmphT = 0.6;
  }

  private updateWrap(dt: number): void {
    const g = this.wrapRoot;
    const w = this.cfg.wrap;
    if (!g) return;
    this.wrapT += dt;
    const k = Math.min(1, this.wrapT / Math.max(0.01, w.popSeconds));
    const pop = k < 1 ? 1 + 0.35 * Math.sin(k * Math.PI) : 1; // overshoot, settle
    g.scale.setScalar(Math.max(0.001, w.scale * k * pop));
    g.rotation.z = Math.sin(this.wrapT * w.wiggleHz * Math.PI * 2) * ((w.wiggleDeg * Math.PI) / 180) * k;
    this.mmphT -= dt;
    if (this.mmphT <= 0) {
      this.mmphT = w.mmphEverySeconds;
      this.mmph = true;
    }
  }
  /** Touching Santa now arrests him. */
  get canCatch(): boolean { return this.type.arrests && this.brain.state === 'chase'; }

  /** Move a hidden responder to its door, then send it to search around a point. */
  dispatchFrom(doorX: number, doorZ: number, x: number, z: number): void {
    this.mover.x = doorX;
    this.mover.z = doorZ;
    this.brain.dispatch(x, z);
    this.watcher.awareness.reset();
    this.syncActive();
  }

  /** Brain + movement + facing. Call every frame; returns the brain's events. */
  update(dt: number, t: number, foe?: Pt): BrainEvent[] {
    const b = this.brain, ty = this.type, m = this.mover, c = this.combat;
    c.update(dt);
    this.flashFx.set(c.flash);
    if (c.wrapped) {
      this.updateWrap(dt);
      return [];
    }
    b.update({ dt, arrived: m.arrived, p: this.watcher.perception });
    const events = b.drain();
    if (events.includes('despawn') || events.includes('dispatched')) this.syncActive();
    if (events.includes('trigger')) {
      this.watcher.awareness.reset();
      this.watcher.enabled = false;
    }
    if (events.includes('rearmed')) this.watcher.enabled = true;
    if (this.disabled) {
      this.disabled.left -= dt;
      this.watcher.enabled = false;
      if (this.disabled.left <= 0) {
        this.disabled = null;
        this.watcher.enabled = this.active && b.state !== 'cooldown';
      }
    }
    if (!this.active) return events;

    m.setGoal(b.goal);
    this.fight(dt, foe);
    this.turn(dt, t, Math.hypot(m.vx, m.vz));
    const w = this.watcher;
    w.pose.x = m.x;
    w.pose.z = m.z;
    w.pose.facing = this.facing;
    w.mods = ALERT.has(b.state) && b.state !== 'suspicious' ? ty.alertMods : NO_MODS;
    this.place();
    this.model.blend(animWeights(Math.hypot(m.vx, m.vz), Math.max(0.1, ty.speed.patrol), Math.max(0.2, ty.speed.chase)));
    this.model.update(dt);
    return events;
  }

  /** Movement for this frame: walk (slowed / stunned), the lunge's windup + dash, and knockback. */
  private fight(dt: number, foe?: Pt): void {
    const b = this.brain, ty = this.type, m = this.mover, c = this.combat, lg = this.lunge;
    let walk = b.pace === 'stop' ? 0 : ty.speed[b.pace] * c.speedMul;
    if (lg) {
      if (c.stunned) lg.interrupt();
      const near = foe && ty.attack ? Math.hypot(foe.x - m.x, foe.z - m.z) <= ty.attack.triggerRange : false;
      const want = !!foe && near && b.state === 'chase' && this.watcher.perception.sees && !c.stunned;
      lg.update(dt, want, (foe?.x ?? 0) - m.x, (foe?.z ?? 0) - m.z);
      if (lg.busy) walk = 0;
    }
    m.update(dt, walk);
    if (lg && lg.phase === 'dash') {
      const r = moveAndCollide(this.grid, m.x, m.z, lg.vx * dt, lg.vz * dt, ty.radius);
      m.x = r.x;
      m.z = r.z;
      m.vx = lg.vx;
      m.vz = lg.vz;
    }
    const k = c.takeKnock(dt);
    if (k) {
      const r = moveAndCollide(this.grid, m.x, m.z, k.dx, k.dz, ty.radius);
      m.x = r.x;
      m.z = r.z;
    }
  }

  /** Cone drawing (every frame; cheap). `t` drives the pulse. */
  updateCone(t: number): void {
    const w = this.watcher, v = this.type.vision;
    const on = this.active && (w.enabled || this.brain.state === 'cooldown');
    this.cone.visible = on;
    if (!on) return;
    const p = w.perception;
    this.cone.update(this.x, this.z, this.facing, {
      range: v.range * w.mods.range, angleDeg: v.angleDeg * w.mods.angle, nearRadius: v.nearRadius * w.mods.range,
    }, p.awareness, p.spotted || this.brain.state === 'chase' || this.brain.state === 'film', p.sees, t);
    if (!w.enabled) this.cone.dim = true;
  }

  private turn(dt: number, t: number, speed: number): void {
    const ty = this.type, b = this.brain, tm = ty.timing;
    if (ty.turnRate <= 0) return;
    let target: number | null = null;
    if (this.lunge?.phase === 'windup') target = Math.atan2(this.lunge.dx, this.lunge.dz);
    else if (speed > 0.2) target = Math.atan2(this.mover.vx, this.mover.vz);
    else if (b.look) target = yawTo(this.x, this.z, b.look.x, b.look.z);
    else if (b.scan) {
      if (!this.wasScanning) this.scanBase = this.facing;
      target = this.scanBase + Math.sin(t * Math.PI * 2 * tm.scanHz) * ((tm.scanDeg * Math.PI) / 180);
    } else if (b.state === 'patrol' && (!this.mover.hasGoal || this.mover.arrived)) target = b.idleYaw;
    this.wasScanning = b.scan && speed <= 0.2;
    if (target === null) return;
    const d = angleDiff(target, this.facing);
    const step = ty.turnRate * dt;
    this.facing += Math.abs(d) <= step ? d : Math.sign(d) * step;
  }

  private place(): void {
    this.root.position.set(this.mover.x, 0, this.mover.z);
    this.root.rotation.y = this.facing;
  }

  private syncActive(): void {
    const on = this.active;
    this.root.visible = on;
    this.watcher.enabled = on;
    this.cone.visible = on;
  }

  private pickWander(home: Pt): Pt {
    const r = this.type.wanderRadius;
    const from: [number, number] = [Math.floor(this.mover.x), Math.floor(this.mover.z)];
    for (let i = 0; i < 10; i++) {
      const a = this.s.rng() * Math.PI * 2, d = r * Math.sqrt(this.s.rng());
      const x = Math.floor(home.x + Math.sin(a) * d), z = Math.floor(home.z + Math.cos(a) * d);
      if (this.grid.isSolid(x, z)) continue;
      if (findPath(this.grid, from, [x, z], 800).length > 0) return { x: x + 0.5, z: z + 0.5 };
    }
    return home;
  }

  dispose(): void {
    this.cone.dispose();
    this.flashFx.dispose();
    this.wrapRoot?.removeFromParent();
    this.root.removeFromParent();
  }
}

