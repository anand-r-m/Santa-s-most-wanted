import type * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../../core/assets/registry';
import type { EnemiesConfig, EnemyType } from '../../entities/enemies/enemyConfig';
import { animWeights } from '../../entities/playerMotion';
import { HitFlash } from '../../render/hitFlash';
import { WrapPresent } from '../../render/wrapPresent';
import type { DuelSim } from '../../systems/duel/duelSim';

/** The duelling enemy's model: follows the sim, pulses while winding up, wobbles when stunned, flashes when hit, pops into a present. */
export class DuelEnemyView {
  readonly model: ModelInstance;
  readonly root: THREE.Object3D;
  wrapped: WrapPresent | null = null;
  private flash: HitFlash;
  private lastX: number;
  private lastZ: number;
  private baseScale: number;

  constructor(private assets: AssetRegistry, private cfg: EnemiesConfig, type: EnemyType, private parent: THREE.Object3D, x: number, z: number) {
    this.model = assets.create(type.model);
    this.root = this.model.root;
    if (type.modelScale !== 1) this.root.scale.multiplyScalar(type.modelScale);
    this.baseScale = this.root.scale.y;
    this.model.blend({ idle: 1 });
    this.flash = new HitFlash(this.root);
    this.lastX = x;
    this.lastZ = z;
    parent.add(this.root);
  }

  update(sim: DuelSim, dt: number, t: number): void {
    if (this.wrapped) {
      this.wrapped.update(dt);
      return;
    }
    const ai = sim.ai, r = this.root;
    r.position.set(ai.x, 0, ai.z);
    r.rotation.y = ai.facing;
    const speed = dt > 0 ? Math.hypot(ai.x - this.lastX, ai.z - this.lastZ) / dt : 0;
    this.lastX = ai.x;
    this.lastZ = ai.z;
    const d = sim.o.def;
    this.model.blend(animWeights(Math.min(speed, 12), Math.max(0.1, d.walkSpeed), Math.max(0.2, d.walkSpeed * 3)));
    this.model.update(dt);
    // Procedural part motion for unrigged Krampus model (body, head, armL, armR, tongue).
    if (sim.isBoss) {
      const armL = r.getObjectByName('armL');
      const armR = r.getObjectByName('armR');
      const head = r.getObjectByName('head');
      const body = r.getObjectByName('body');
      const swing = ai.state === 'windup' ? -1.1 : ai.state === 'active' ? 0.9 : Math.sin(t * 4) * 0.25;
      if (armL) armL.rotation.x = swing;
      if (armR) armR.rotation.x = ai.state === 'windup' ? -1.1 : ai.state === 'active' ? 0.9 : -swing;
      if (head) head.rotation.z = ai.state === 'stunned' ? Math.sin(t * 14) * 0.35 : Math.sin(t * 2.5) * 0.08;
      if (body) body.position.y = Math.abs(Math.sin(t * 3.5)) * 0.06;
    }
    // Telegraph on the body: it squashes and glows while winding up.
    const wind = ai.state === 'windup' ? ai.windupProgress : 0;
    r.scale.y = this.baseScale * (1 - 0.12 * wind);
    r.rotation.z = ai.state === 'stunned' ? Math.sin(t * 22) * 0.18 : 0;
    this.flash.set(Math.max(sim.enemy.flash, wind > 0 ? 0.25 + 0.25 * Math.sin(t * 28) : 0));
  }

  /** Defeated: swap the model for the gift-wrapped present at the same spot. */
  wrap(x: number, z: number): void {
    if (this.wrapped) return;
    this.root.visible = false;
    this.wrapped = new WrapPresent(this.assets, this.cfg.wrap, this.parent, x, z);
  }

  dispose(): void {
    this.flash.dispose();
    this.wrapped?.dispose();
    this.root.removeFromParent();
  }
}
