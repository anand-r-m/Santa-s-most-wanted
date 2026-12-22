import * as THREE from 'three';
import type { Grid } from '../world/grid';
import type { EventBus } from '../core/events';
import type { Input } from '../core/input/input';
import { screenToWorld } from '../core/input/joystick';
import type { AssetRegistry, ModelInstance } from '../core/assets/registry';
import type { Puffs } from '../render/particles/puffs';
import type { PlayerConfig } from './playerConfig';
import { PlayerMotion, animWeights } from './playerMotion';

export interface Basis {
  right: { x: number; z: number };
  forward: { x: number; z: number };
}

/** Santa: reads Input, drives PlayerMotion, owns the model + animation blend + dash VFX + gameplay events. */
export class Player {
  readonly motion: PlayerMotion;
  readonly model: ModelInstance;
  readonly root: THREE.Object3D;
  /** Extra height above the ground (delivery hop). */
  lift = 0;
  /** Visual-only pose override (chimney drop / climb). Motion and collision are untouched. */
  pose: { x: number; y: number; z: number; scale: number } | null = null;
  /** Attack / ability presses become bus events only in duels (the exterior has no combat). */
  combatEnabled = false;
  /** Max speed as a fraction of run speed while tiptoeing (hold C). 1 = no tiptoe. */
  tiptoeFraction = 1;
  private puffTimer = 0;
  private lastX: number;
  private lastZ: number;

  constructor(
    cfg: PlayerConfig,
    grid: Grid,
    assets: AssetRegistry,
    private bus: EventBus,
    private puffs: Puffs,
    x: number,
    z: number,
  ) {
    this.motion = new PlayerMotion(cfg, grid, x, z);
    this.model = assets.create('santa');
    this.root = this.model.root;
    this.model.blend({ idle: 1 });
    this.lastX = x;
    this.lastZ = z;
    this.syncTransform();
  }

  get x(): number { return this.motion.x; }
  get z(): number { return this.motion.z; }
  get vx(): number { return this.motion.vx; }
  get vz(): number { return this.motion.vz; }
  get invulnerable(): boolean { return this.motion.invulnerable; }

  /** `controlled` false = ignore input (debug free-cam). */
  update(dt: number, input: Input, basis: Basis, controlled: boolean): void {
    const m = this.motion;
    const a = controlled ? input.axis() : { x: 0, y: 0 };
    const dir = screenToWorld(a.x, a.y, basis.right, basis.forward);
    if (controlled && this.tiptoeFraction < 1 && input.isDown('tiptoe')) {
      dir.x *= this.tiptoeFraction;
      dir.z *= this.tiptoeFraction;
    }
    if (controlled) {
      if (this.combatEnabled) {
        if (input.pressed('attack')) this.bus.emit('input:attack', {});
        if (input.pressed('super')) this.bus.emit('input:super', {});
        if (input.pressed('ability1')) this.bus.emit('input:ability', { slot: 1 });
        if (input.pressed('ability2')) this.bus.emit('input:ability', { slot: 2 });
        if (input.pressed('ability3')) this.bus.emit('input:ability', { slot: 3 });
      }
      if (input.pressed('interact')) this.bus.emit('input:interact', {});
    }
    const dashed = m.update(dt, dir.x, dir.z, controlled && input.pressed('dash'));
    if (dashed) {
      const l = Math.hypot(m.vx, m.vz) || 1;
      this.puffs.emit(m.x, m.z, 7, -m.vx / l, -m.vz / l);
      this.puffTimer = 0;
      this.bus.emit('player:dashed', { x: m.x, z: m.z });
    } else if (m.dashing) {
      this.puffTimer -= dt;
      if (this.puffTimer <= 0) {
        this.puffTimer = 0.04;
        this.puffs.emit(m.x, m.z, 2, -m.vx / m.speed, -m.vz / m.speed);
      }
    }
    const w = animWeights(m.speed, m.cfg.walkSpeed, m.cfg.runSpeed);
    this.model.blend(w);
    this.model.update(dt);
    this.syncTransform();
    if (m.x !== this.lastX || m.z !== this.lastZ) {
      this.lastX = m.x;
      this.lastZ = m.z;
      this.bus.emit('player:moved', { x: m.x, z: m.z });
    }
  }

  private syncTransform(): void {
    const p = this.pose;
    if (p) this.root.position.set(p.x, p.y, p.z);
    else this.root.position.set(this.motion.x, this.lift, this.motion.z);
    this.root.scale.setScalar(p ? p.scale : 1);
    this.root.rotation.y = this.motion.facing;
  }
}
