import type * as THREE from 'three';
import type { AssetRegistry } from '../core/assets/registry';
import type { WrapConfig } from '../entities/enemies/enemyConfig';

/** The gift-wrapped present a defeated enemy turns into: pops in with an overshoot, then wiggles and says "mmph!". */
export class WrapPresent {
  readonly root: THREE.Object3D;
  private t = 0;
  private mmphT = 0.6;
  private mmph = false;

  constructor(assets: AssetRegistry, private cfg: WrapConfig, parent: THREE.Object3D, x: number, z: number) {
    this.root = assets.create(cfg.model).root;
    this.root.position.set(x, 0, z);
    this.root.scale.setScalar(0.001);
    parent.add(this.root);
  }

  update(dt: number): void {
    const w = this.cfg;
    this.t += dt;
    const k = Math.min(1, this.t / Math.max(0.01, w.popSeconds));
    const pop = k < 1 ? 1 + 0.35 * Math.sin(k * Math.PI) : 1;
    this.root.scale.setScalar(Math.max(0.001, w.scale * k * pop));
    this.root.rotation.z = Math.sin(this.t * w.wiggleHz * Math.PI * 2) * ((w.wiggleDeg * Math.PI) / 180) * k;
    this.mmphT -= dt;
    if (this.mmphT <= 0) {
      this.mmphT = w.mmphEverySeconds;
      this.mmph = true;
    }
  }

  /** True once after each "mmph!". */
  takeMmph(): boolean {
    const m = this.mmph;
    this.mmph = false;
    return m;
  }

  dispose(): void {
    this.root.removeFromParent();
  }
}
