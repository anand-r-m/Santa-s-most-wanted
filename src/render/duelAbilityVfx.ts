/** Visuals for the Gift Decoy (a fake present on the floor) and the Candy Cane Hook (a line from Santa to the enemy). */
import * as THREE from 'three';
import { disposeObject } from './renderer';

export class AbilityVfx {
  readonly root = new THREE.Group();
  private decoy = new THREE.Group();
  private hookLine: THREE.Line;
  private hookLeft = 0;
  private t = 0;

  constructor() {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), new THREE.MeshStandardMaterial({ color: '#2E8B57', roughness: 0.7 }));
    box.position.y = 0.28;
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.58, 0.14), new THREE.MeshStandardMaterial({ color: '#F2C94C', roughness: 0.5 }));
    const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.74), ribbonA.material);
    ribbonA.position.y = ribbonB.position.y = 0.28;
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), ribbonA.material);
    bow.position.y = 0.66;
    this.decoy.add(box, ribbonA, ribbonB, bow);
    this.decoy.visible = false;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.hookLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#F7F3EA', transparent: true }));
    this.hookLine.frustumCulled = false;
    this.hookLine.visible = false;
    this.root.add(this.decoy, this.hookLine);
  }

  /** Flash the hook line for `seconds`. */
  hook(seconds: number): void {
    this.hookLeft = seconds;
  }

  update(dt: number, decoy: { x: number; z: number; left: number } | null, santa: { x: number; z: number }, enemy: { x: number; z: number }): void {
    this.t += dt;
    this.decoy.visible = !!decoy;
    if (decoy) {
      this.decoy.position.set(decoy.x, 0, decoy.z);
      // Blinks in the last second.
      this.decoy.visible = decoy.left > 1 || Math.floor(this.t * 10) % 2 === 0;
      this.decoy.rotation.y = this.t * 1.5;
    }
    this.hookLeft = Math.max(0, this.hookLeft - dt);
    this.hookLine.visible = this.hookLeft > 0;
    if (this.hookLeft > 0) {
      const p = this.hookLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      p.setXYZ(0, santa.x, 0.9, santa.z);
      p.setXYZ(1, enemy.x, 0.9, enemy.z);
      p.needsUpdate = true;
      (this.hookLine.material as THREE.LineBasicMaterial).opacity = Math.min(1, this.hookLeft * 4);
    }
  }

  dispose(): void {
    disposeObject(this.root);
  }
}
