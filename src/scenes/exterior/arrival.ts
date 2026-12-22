/** The start of a night: Santa drops in, lands in a puff of snow, and a gold ring marks him for a moment. */
import * as THREE from 'three';
import type { Player } from '../../entities/player';
import type { Puffs } from '../../render/particles/puffs';
import { ringMesh } from '../../render/rings';
import { disposeObject } from '../../render/renderer';
import type { ExteriorConfig } from '../../systems/exteriorConfig';

export class Arrival {
  private t = 0;
  private landed = false;
  private ring: THREE.Mesh | null;

  constructor(private scene: THREE.Scene, private player: Player, private puffs: Puffs, private cfg: ExteriorConfig['arrival'], private onLand: () => void) {
    this.ring = ringMesh(cfg.ringRadius, cfg.ringColor, 0, 0.14);
    this.ring.position.set(player.x, 0.08, player.z);
    scene.add(this.ring);
    this.pose(0);
  }

  /** Santa is still in the air: no controls, and nobody can notice him. */
  get falling(): boolean {
    return !this.landed;
  }

  private pose(k: number): void {
    this.player.pose = { x: this.player.x, y: this.cfg.height * (1 - k * k), z: this.player.z, scale: 1 };
  }

  update(dt: number): void {
    if (!this.ring) return;
    const c = this.cfg;
    // A slow first frame (shaders compiling) must not swallow the drop.
    this.t += Math.min(dt, 0.05);
    const fall = (this.t - c.delaySeconds) / c.dropSeconds;
    if (fall < 1) this.pose(Math.max(0, fall));
    else if (!this.landed) {
      this.landed = true;
      this.player.pose = null;
      this.puffs.emit(this.player.x, this.player.z, c.puffs);
      this.onLand();
    }
    // Before landing the ring closes in on the spot; afterwards it pulses under Santa and fades.
    const mat = this.ring.material as THREE.MeshBasicMaterial;
    this.ring.position.set(this.player.x, 0.08, this.player.z);
    if (!this.landed) {
      const k = Math.min(1, this.t / (c.delaySeconds + c.dropSeconds));
      this.ring.scale.setScalar(c.ringRadius * (2.4 - 1.4 * k));
      mat.opacity = 0.9 * k;
    } else {
      const u = (this.t - c.delaySeconds - c.dropSeconds) / (c.totalSeconds - c.delaySeconds - c.dropSeconds);
      this.ring.scale.setScalar(c.ringRadius * (1 + 0.18 * Math.sin(u * Math.PI * 4)));
      mat.opacity = 0.9 * Math.max(0, 1 - u * u);
      if (u >= 1) this.dispose();
    }
  }

  dispose(): void {
    if (!this.ring) return;
    this.scene.remove(this.ring);
    disposeObject(this.ring);
    this.ring = null;
  }
}
