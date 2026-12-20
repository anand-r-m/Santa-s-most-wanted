import * as THREE from 'three';
import type { GameContext, Scene } from './Scene';
import { disposeObject } from '../render/renderer';
import type { ModelInstance } from '../core/assets/registry';

/** M0 placeholder: a blank night scene with a spinning gift. Replaced by the level renderer in M1. */
export class ExteriorScene implements Scene {
  readonly id = 'exterior' as const;
  readonly three = new THREE.Scene();
  camera = new THREE.OrthographicCamera();
  private gift: ModelInstance | null = null;
  private offResize: (() => void) | null = null;

  enter(ctx: GameContext): void {
    this.three.background = new THREE.Color('#0F1630');
    this.three.add(new THREE.HemisphereLight('#8FA8D8', '#0F1630', 1.2));
    const moon = new THREE.DirectionalLight('#8FA8D8', 1.5);
    moon.position.set(-5, 10, 4);
    this.three.add(moon);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: '#E8F0FF' }),
    );
    this.three.add(ground);
    this.gift = ctx.assets.create('gift_classic');
    this.three.add(this.gift.root);
    const cam = this.camera;
    cam.position.set(10, 10, 10);
    cam.lookAt(0, 0, 0);
    this.offResize = ctx.view.onResize((w, h) => {
      const vh = 6;
      cam.left = (-vh * w) / h / 2;
      cam.right = (vh * w) / h / 2;
      cam.top = vh / 2;
      cam.bottom = -vh / 2;
      cam.near = 0.1;
      cam.far = 100;
      cam.updateProjectionMatrix();
    });
  }

  update(dt: number): void {
    if (this.gift) this.gift.root.rotation.y += dt;
  }

  exit(): void {
    this.offResize?.();
    disposeObject(this.three);
    this.three.clear();
  }
}
