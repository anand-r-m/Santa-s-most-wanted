import * as THREE from 'three';

/** Camera-trap flash: a white additive ball that pops and fades at the lens (bloom picks it up). */
export class Flashes {
  readonly root = new THREE.Group();
  private geo = new THREE.SphereGeometry(0.5, 12, 8);
  private items: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }[] = [];

  constructor(private seconds: number, private size: number, private color: string) {
    this.root.name = 'flashes';
  }

  emit(x: number, y: number, z: number): void {
    let it = this.items.find((i) => i.t >= this.seconds);
    if (!it) {
      const mat = new THREE.MeshBasicMaterial({ color: this.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.renderOrder = 3;
      this.root.add(mesh);
      it = { mesh, mat, t: 0 };
      this.items.push(it);
    }
    it.t = 0;
    it.mesh.position.set(x, y, z);
    it.mesh.visible = true;
  }

  update(dt: number): void {
    for (const it of this.items) {
      if (it.t >= this.seconds) continue;
      it.t += dt;
      const k = Math.min(1, it.t / this.seconds);
      it.mesh.scale.setScalar(0.3 + this.size * Math.sqrt(k));
      it.mat.opacity = (1 - k) * 1.6;
      it.mesh.visible = k < 1;
    }
  }

  dispose(): void {
    this.geo.dispose();
    for (const it of this.items) it.mat.dispose();
    this.root.removeFromParent();
  }
}
