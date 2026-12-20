import * as THREE from 'three';

/**
 * Falling snow: one Points cloud in a box around the camera focus; flakes wrap around so the
 * count stays constant. Size in screen pixels (≥ 2 render px, survives the pixel filter).
 */
export class Snow {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;

  constructor(count: number, private half = 18, private height = 14) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.pos[i * 3] = (Math.random() * 2 - 1) * half;
      this.pos[i * 3 + 1] = Math.random() * height;
      this.pos[i * 3 + 2] = (Math.random() * 2 - 1) * half;
      this.vel[i] = 0.8 + Math.random() * 1.2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xe8f0ff, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = 'snow';
  }

  update(dt: number, t: number, focus: THREE.Vector3): void {
    const { pos, vel, half, height } = this;
    const n = vel.length;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      pos[k + 1]! -= vel[i]! * dt;
      pos[k]! += Math.sin(t * 0.7 + i) * 0.25 * dt;
      if (pos[k + 1]! < 0) pos[k + 1] = height;
      // wrap horizontally around the focus point
      let dx = pos[k]! - focus.x;
      let dz = pos[k + 2]! - focus.z;
      if (dx > half) dx -= half * 2;
      else if (dx < -half) dx += half * 2;
      if (dz > half) dz -= half * 2;
      else if (dz < -half) dz += half * 2;
      pos[k] = focus.x + dx;
      pos[k + 2] = focus.z + dz;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
