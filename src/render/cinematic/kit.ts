/** Small helpers for the cinematic sets (intro / ending): flat materials, fit-a-model-to-a-size, a gradient sky, a spark spray. */
import * as THREE from 'three';

export const lambert = (color: string | number, opts: { emissive?: string | number; glow?: number; side?: THREE.Side } = {}): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, side: opts.side ?? THREE.FrontSide, ...(opts.emissive !== undefined ? { emissive: opts.emissive, emissiveIntensity: opts.glow ?? 1 } : {}) });

/** Unlit colour (screens, sun, flames). */
export const basic = (color: string | number, opacity = 1, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side, fog: false, depthWrite: opacity >= 1 });

export function slab(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}

export function plane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  return m;
}

/** Scale `obj` uniformly so one of its sizes equals the target (the other sizes follow). Returns the box size afterwards. Models are ~0.5 m per unit, so never trust raw scale. */
export function fitTo(obj: THREE.Object3D, target: { height?: number; width?: number; length?: number }): THREE.Vector3 {
  obj.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const ratio = target.height !== undefined ? target.height / size.y : target.width !== undefined ? target.width / size.x : (target.length ?? 1) / size.z;
  if (Number.isFinite(ratio) && ratio > 0) obj.scale.multiplyScalar(ratio);
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
}

/** A vertical colour ramp as a texture (scene.background stretches it over the screen). Null without a DOM (tests). */
export function gradientTexture(stops: [number, string][]): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, col] of stops) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A fixed pool of additive sparks / embers (one Points object). */
export class Sparks {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private next = 0;

  constructor(private n = 60, color = 0xffb547, size = 5) {
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.points.frustumCulled = false;
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
  }

  emit(x: number, y: number, z: number, count: number, spread = 0.6, up = 1.6): void {
    for (let c = 0; c < count; c++) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      this.pos.set([x, y, z], i * 3);
      this.vel.set([(Math.random() - 0.5) * spread, up * (0.5 + Math.random()), (Math.random() - 0.5) * spread], i * 3);
      this.life[i] = 0.6 + Math.random() * 0.8;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      const k = i * 3;
      this.pos[k]! += this.vel[k]! * dt;
      this.pos[k + 1]! += this.vel[k + 1]! * dt;
      this.pos[k + 2]! += this.vel[k + 2]! * dt;
      this.vel[k + 1]! -= 0.8 * dt;
      if (this.life[i]! <= 0) this.pos[k + 1] = -999;
    }
    this.points.geometry.attributes.position!.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

export const lerp = THREE.MathUtils.lerp;
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** 0..1 progress of `t` inside [from, from + len]. */
export const span = (t: number, from: number, len: number): number => clamp01((t - from) / len);

/** Like `fitTo({ length })` but for models whose long axis may lie along x: turn them to run along z first. */
export function fitLength(obj: THREE.Object3D, length: number): void {
  obj.updateMatrixWorld(true);
  const s = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  if (s.x > s.z) obj.rotation.y += Math.PI / 2;
  fitTo(obj, { length });
}
