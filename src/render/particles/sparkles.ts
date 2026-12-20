import * as THREE from 'three';

/** Pooled gold sparkle burst (small octahedra that fly out, fall and shrink). One InstancedMesh. */
export class Sparkles {
  readonly mesh: THREE.InstancedMesh;
  private data: { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; spin: number }[] = [];
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();

  constructor(color: string, private size: number, private seconds: number, private capacity = 96) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'sparkles';
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < capacity; i++) {
      this.data.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, spin: 0 });
      this.mesh.setMatrixAt(i, this.m);
    }
  }

  burst(x: number, y: number, z: number, count: number): void {
    for (let n = 0; n < count; n++) {
      const d = this.data[this.next]!;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2.2;
      d.p.set(x, y, z);
      d.v.set(Math.cos(a) * sp, 2 + Math.random() * 2.5, Math.sin(a) * sp);
      d.max = d.life = this.seconds * (0.6 + Math.random() * 0.4);
      d.spin = Math.random() * 6;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      const d = this.data[i]!;
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        this.m.makeScale(0, 0, 0);
      } else {
        d.v.y -= 6 * dt;
        d.p.addScaledVector(d.v, dt);
        const k = d.life / d.max;
        this.e.set(d.spin * k, d.spin * 2 * k, 0);
        this.q.setFromEuler(this.e);
        this.s.setScalar(this.size * k);
        this.m.compose(d.p, this.q, this.s);
      }
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
