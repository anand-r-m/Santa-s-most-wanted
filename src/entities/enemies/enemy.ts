import type * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { Grid } from '../../world/grid';
import { NO_MODS, makeWatcher, type Watcher } from '../../world/detection';
import { angleDiff, yawTo } from '../../world/sight';
import { findPath } from '../../world/pathfinding';
import type { SightGrid } from '../../world/sight';
import { WrapPresent } from '../../render/wrapPresent';
import { VisionConeMesh } from '../../render/visionCone';
import { animWeights } from '../playerMotion';
import type { EnemiesConfig, EnemyType } from './enemyConfig';
import { EnemyBrain, type BrainEvent, type BrainOptions, type Pt } from './brain';
import { ChaserBrain } from './taxAgent';
import { StreamerBrain } from './youtuberKid';
import { TrapBrain } from './cameraTrap';
import { ShouterBrain } from './cameraDad';
import { DroneBrain } from './drone';
import { AuntyBrain } from './aunty';
import { Mover } from './mover';

export function createBrain(type: EnemyType, o: BrainOptions): EnemyBrain {
  switch (type.kind) {
    case 'chaser': return new ChaserBrain(o);
    case 'streamer': return new StreamerBrain(o);
    case 'trap': return new TrapBrain(o, type.rearmSeconds);
    case 'drone': return new DroneBrain(o);
    case 'aunty': return new AuntyBrain(o);
    case 'shouter': return new ShouterBrain(o);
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
  /** Defeated in a duel: a gift-wrapped present stands here for the rest of the region. */
  wrapped: WrapPresent | null = null;
  /** Seconds left stunned (it stands still). Set after Santa escapes a duel. */
  stunLeft = 0;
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
      indoor: t.indoor,
    });
    this.watcher = makeWatcher({ vision: t.vision, awareness: t.awareness, hearing: t.hearing }, { x: s.x, z: s.z, facing: this.facing });
    this.model = assets.create(t.model);
    this.root = this.model.root;
    if (t.modelScale !== 1) this.root.scale.multiplyScalar(t.modelScale);
    this.model.blend({ idle: 1 });
    this.cone = new VisionConeMesh(sight, cfg.cone);
    this.syncActive();
    this.place();
  }

  get id(): string { return this.s.id; }
  get type(): EnemyType { return this.s.type; }
  get x(): number { return this.mover.x; }
  get z(): number { return this.mover.z; }
  get state(): EnemyBrain['state'] { return this.brain.state; }
  get active(): boolean { return !this.wrapped && this.brain.state !== 'inactive'; }
  /** Touching Santa now starts a duel / arrests him (never while stunned or wrapped). */
  get canCatch(): boolean { return (this.type.arrests || !!this.type.duel) && this.brain.state === 'chase' && this.stunLeft <= 0 && !this.wrapped; }

  /** Defeated in a duel: pop into a gift-wrapped present that stays for the rest of the region. */
  wrap(): void {
    if (this.wrapped) return;
    this.watcher.enabled = false;
    this.watcher.awareness.reset();
    this.root.visible = false;
    this.cone.visible = false;
    this.wrapped = new WrapPresent(this.assets, this.cfg.wrap, this.root.parent ?? this.root, this.mover.x, this.mover.z);
  }

  /** Move a hidden responder to its door, then send it to search around a point. */
  dispatchFrom(doorX: number, doorZ: number, x: number, z: number): void {
    this.mover.x = doorX;
    this.mover.z = doorZ;
    this.brain.dispatch(x, z);
    this.watcher.awareness.reset();
    this.syncActive();
  }

  /** Brain + movement + facing. Call every frame; returns the brain's events. */
  update(dt: number, t: number): BrainEvent[] {
    const b = this.brain, ty = this.type, m = this.mover;
    if (this.wrapped) {
      this.wrapped.update(dt);
      return [];
    }
    this.stunLeft = Math.max(0, this.stunLeft - dt);
    b.update({ dt, arrived: m.arrived, p: this.watcher.perception, self: m });
    const events = b.drain();
    if (events.includes('despawn') || events.includes('dispatched')) this.syncActive();
    if (events.includes('trigger')) {
      this.watcher.awareness.reset();
      this.watcher.enabled = false;
    }
    if (events.includes('rearmed')) this.watcher.enabled = true;
    if (!this.active) return events;

    m.setGoal(b.goal);
    m.update(dt, b.pace === 'stop' || this.stunLeft > 0 ? 0 : ty.speed[b.pace]);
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
    if (speed > 0.2) target = Math.atan2(this.mover.vx, this.mover.vz);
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
    this.wrapped?.dispose();
    this.root.removeFromParent();
  }
}

