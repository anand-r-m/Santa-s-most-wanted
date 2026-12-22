/**
 * The Reindeer Stampede: a small herd charges across the arena, through the enemy. The instances are built once (hidden),
 * share the model's geometry, and go with the scene's disposeObject sweep.
 */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { Puffs } from '../../render/particles/puffs';
import { fitLength } from '../../render/cinematic/kit';

/** Lane offset (across) and how far behind the leader (along), in metres. */
const HERD: [number, number][] = [[0, 0], [1.2, 1.4], [-1.2, 1.7], [2.4, 3.2], [-2.3, 3.6], [0.4, 3.9], [-0.8, 5.6]];
const DEER_LENGTH = 1.5;

export class Stampede {
  static readonly MODEL = 'hol_reindeer';
  readonly root = new THREE.Group();
  private deer: THREE.Object3D[];
  private t = 0;
  private dur = 0;
  private hitAt = 0;
  private from = new THREE.Vector2();
  private dir = new THREE.Vector2();
  private speed = 0;
  private puffT = 0;

  constructor(assets: AssetRegistry, cx: number, cz: number, private radius: number) {
    this.root.name = 'stampede';
    this.deer = HERD.map(() => {
      const d = assets.create(Stampede.MODEL);
      fitLength(d.root, DEER_LENGTH);
      const holder = new THREE.Group(); // fitLength may rotate the model: steer the holder
      holder.add(d.root);
      this.root.add(holder);
      return holder;
    });
    this.root.visible = false;
    this.from.set(cx, cz);
  }

  /** Charge from Santa's side through (ex, ez); the leader reaches it `hitAt` seconds in. */
  start(sx: number, sz: number, ex: number, ez: number, hitAt: number, seconds: number): void {
    this.dir.set(ex - sx, ez - sz);
    if (this.dir.lengthSq() < 1e-4) this.dir.set(-1, 0);
    this.dir.normalize();
    this.from.set(ex, ez);
    this.speed = (this.radius * 2 + 3) / Math.max(0.1, hitAt);
    this.hitAt = hitAt;
    this.dur = seconds;
    this.t = 0;
    this.puffT = 0;
    this.root.visible = true;
    this.place();
  }

  update(dt: number, puffs: Puffs): void {
    if (!this.root.visible) return;
    this.t += dt;
    if (this.t >= this.dur) {
      this.root.visible = false;
      return;
    }
    this.place();
    this.puffT -= dt;
    if (this.puffT > 0) return;
    this.puffT = 0.07;
    for (const d of this.deer) puffs.emit(d.position.x, d.position.z, 1, -this.dir.x, -this.dir.y);
  }

  private place(): void {
    const yaw = Math.atan2(this.dir.x, this.dir.y);
    this.deer.forEach((d, i) => {
      const [across, behind] = HERD[i]!;
      const along = this.speed * (this.t - this.hitAt) - behind;
      d.position.set(this.from.x + this.dir.x * along - this.dir.y * across, Math.abs(Math.sin(this.t * 14 + i * 1.3)) * 0.35, this.from.y + this.dir.y * along + this.dir.x * across);
      d.rotation.y = yaw;
    });
  }
}
