import * as THREE from 'three';

/** Chimney smoke: one Points cloud of soft puffs that rise, drift and fade (per-particle alpha through a 4-component colour). */
export class HomeSmoke {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private tex: THREE.CanvasTexture;

  constructor(private origin: THREE.Vector3, private n: number, private rise: number, size: number, private seconds: number) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c);
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    const mat = new THREE.PointsMaterial({ map: this.tex, size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, fog: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = 'smoke';
    this.update(0);
  }

  update(t: number): void {
    for (let i = 0; i < this.n; i++) {
      const k = (((t / this.seconds + i / this.n) % 1) + 1) % 1;
      this.pos[i * 3] = this.origin.x + Math.sin(k * 6 + i * 1.7) * 0.35 * k + k * 1.6;
      this.pos[i * 3 + 1] = this.origin.y + k * this.rise;
      this.pos[i * 3 + 2] = this.origin.z + Math.cos(k * 5 + i) * 0.25 * k;
      const a = Math.sin(Math.PI * k) * 0.5;
      this.col.set([0.78, 0.82, 0.92, a], i * 4);
    }
    this.points.geometry.attributes.position!.needsUpdate = true;
    this.points.geometry.attributes.color!.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}
