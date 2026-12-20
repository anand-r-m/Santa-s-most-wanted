/**
 * The sleeping kid: lies on the bed (model tipped back, head toward the bed's -z end) and sits up when
 * woken. Visual only: the wake meter (systems/wakeMeter) holds the state.
 */
import * as THREE from 'three';
import type { AssetRegistry, ModelInstance } from '../core/assets/registry';

const LIE = -Math.PI / 2;
const SIT = -0.35;

export class SleepingKid {
  readonly root = new THREE.Group();
  readonly model: ModelInstance;
  private pivot = new THREE.Group();
  private sit = 0;
  private sitting = false;
  private t = 0;

  /** (x, z) = bed centre, y = mattress height, rotY = the bed's yaw. */
  constructor(assets: AssetRegistry, x: number, y: number, z: number, rotY: number) {
    this.model = assets.create('kid_sleeping');
    this.model.blend({ idle: 1 });
    this.root.add(this.pivot);
    this.pivot.add(this.model.root);
    // Measure with the root at identity: hips (≈42% of height) become the pivot so he sits up in place.
    this.root.updateMatrixWorld(true);
    const up = new THREE.Box3().setFromObject(this.model.root);
    if (!up.isEmpty()) this.model.root.position.y = -(up.min.y + (up.max.y - up.min.y) * 0.42);
    // Lying down: centre the body on the bed and rest its lowest point on the mattress.
    this.pivot.rotation.x = LIE;
    this.root.updateMatrixWorld(true);
    const lie = new THREE.Box3().setFromObject(this.model.root);
    if (!lie.isEmpty()) this.pivot.position.set(-(lie.min.x + lie.max.x) / 2, -lie.min.y, -(lie.min.z + lie.max.z) / 2);
    this.root.position.set(x, y, z);
    this.root.rotation.y = rotY;
  }

  /** M5 placeholder for "the kid wakes": sit up. M7's dialogue may lie him back down (sitUp(false)). */
  sitUp(on = true): void {
    this.sitting = on;
  }

  update(dt: number): void {
    this.t += dt;
    const target = this.sitting ? 1 : 0;
    this.sit += (target - this.sit) * Math.min(1, dt * 6);
    // Breathing while asleep.
    const breathe = this.sitting ? 0 : Math.sin(this.t * 2.2) * 0.02;
    this.pivot.rotation.x = LIE + (SIT - LIE) * this.sit + breathe;
    this.model.update(dt);
  }

  dispose(): void {
    this.root.removeFromParent();
  }
}
