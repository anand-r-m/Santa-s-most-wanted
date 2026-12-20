import type * as THREE from 'three';
import type { View } from './renderer';

/** Post-processing pipeline. M0: direct render. M1 adds bloom + pixel filter. */
export class Post {
  constructor(readonly view: View) {}

  render(scene: THREE.Scene, camera: THREE.Camera, _dt: number): void {
    this.view.renderer.render(scene, camera);
  }

  setPixelFilter(_on: boolean): void {}

  dispose(): void {}
}
