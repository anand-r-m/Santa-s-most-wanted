import * as THREE from 'three';

/** Pooled snow/dust puffs: little spheres that rise, grow slightly and shrink away. One InstancedMesh. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private size: Float32Array;
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(private capacity = 48, color = 0xe8f0ff) {
    const geo = new THREE.IcosahedronGeometry(0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'puffs';
    const n = capacity;
    this.px = new Float32Array(n); this.py = new Float32Array(n); this.pz = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.vz = new Float32Array(n);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.size = new Float32Array(n);
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.m);
  }

  /** Burst at (x, z). (dirX, dirZ) is the direction the puffs drift (e.g. opposite to travel). */
  emit(x: number, z: number, count: number, dirX = 0, dirZ = 0, y = 0): void {
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 0.9;
      this.px[i] = x + Math.cos(a) * 0.15;
      this.pz[i] = z + Math.sin(a) * 0.15;
      this.py[i] = y + 0.1 + Math.random() * 0.15;
      this.vx[i] = Math.cos(a) * sp * 0.6 + dirX * 1.6;
      this.vz[i] = Math.sin(a) * sp * 0.6 + dirZ * 1.6;
      this.vy[i] = 0.5 + Math.random() * 0.7;
      this.max[i] = this.life[i] = 0.35 + Math.random() * 0.25;
      this.size[i] = 0.28 + Math.random() * 0.22;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      const l = this.life[i]!;
      if (l <= 0) continue;
      const nl = l - dt;
      this.life[i] = nl;
      if (nl <= 0) {
        this.m.makeScale(0, 0, 0);
      } else {
        const k = nl / this.max[i]!;
        this.px[i]! += this.vx[i]! * dt;
        this.py[i]! += this.vy[i]! * dt;
        this.pz[i]! += this.vz[i]! * dt;
        this.vx[i]! *= 0.94; this.vz[i]! *= 0.94;
        this.p.set(this.px[i]!, this.py[i]!, this.pz[i]!);
        this.s.setScalar(this.size[i]! * (0.6 + 0.4 * k));
        this.m.compose(this.p, this.q, this.s);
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
