/**
 * The visible lamp of a sweeping searchlight, in every region: a pole on a tripod at the light's tile,
 * a head that turns with the sweep, and a faint beam from the lamp down into the ground cone.
 */
import * as THREE from 'three';
import { searchlight } from './procedural/b_detect';

const HEIGHT = 2.4;
/** How far ahead the shaft meets the ground; short, so it stays clear of nearby walls. */
const REACH = 3;
const SEGMENTS = 6;
const OPACITY = 0.14;

export class SearchlightMount {
  readonly root: THREE.Object3D;
  readonly head: THREE.Object3D;
  private shaft: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(x: number, z: number, angleDeg: number) {
    this.root = searchlight({ bare: true, height: HEIGHT, aimAt: REACH });
    this.root.position.set(x, 0, z);
    this.head = this.root.getObjectByName('head')!;
    const half = (angleDeg / 2) * (Math.PI / 180);
    const pos = [0, 0, 0];
    const index: number[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = -half + (2 * half * i) / SEGMENTS;
      pos.push(Math.sin(a) * REACH, 0.08 - HEIGHT, Math.cos(a) * REACH);
      if (i < SEGMENTS) index.push(0, i + 1, i + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    this.shaft = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: OPACITY, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.shaft.name = 'shaft';
    this.head.add(this.shaft);
  }

  update(facing: number, color: THREE.Color): void {
    this.head.rotation.y = facing;
    this.shaft.material.color.copy(color);
  }

  /** Frees this lamp's geometry and beam material (the factory's other materials are shared). */
  dispose(): void {
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.shaft.material.dispose();
    this.root.removeFromParent();
  }
}
