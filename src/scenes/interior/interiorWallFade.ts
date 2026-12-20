/**
 * Camera-facing wall sections that stand between the camera and Santa fade to `alpha` so he is never hidden.
 * `occludes` is the pure test (a ray from Santa toward the camera against the wall tile's box); WallFade holds the
 * per-instance fade attribute (aFade) that the wall materials read (see fadeable()).
 */
import * as THREE from 'three';

export interface WallTile {
  x: number;
  z: number;
  height: number;
}

/** True if the ray from (px, py, pz) along `dir` (toward the camera) hits the wall tile's box, inflated by `pad` sideways. */
export function occludes(t: WallTile, px: number, py: number, pz: number, dir: { x: number; y: number; z: number }, pad: number): boolean {
  let t0 = 0, t1 = Infinity;
  const slab = (o: number, d: number, lo: number, hi: number): boolean => {
    if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
    let a = (lo - o) / d, b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    return t0 <= t1;
  };
  return slab(px, dir.x, t.x - pad, t.x + 1 + pad) && slab(pz, dir.z, t.z - pad, t.z + 1 + pad) && slab(py, dir.y, 0, t.height);
}

/** Unit vector from the focus toward the camera. */
export function cameraDir(yawDeg: number, pitchDeg: number): { x: number; y: number; z: number } {
  const yaw = (yawDeg * Math.PI) / 180, pitch = (pitchDeg * Math.PI) / 180;
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
}

export interface FadeConfig {
  alpha: number;
  rate: number;
  pad: number;
  targetHeight: number;
}

/** Sample heights on Santa, as fractions of `targetHeight` (feet-ish, torso). */
const HEIGHTS = [0.2, 0.6];

export class WallFade {
  /** Shared by every wall / cap / skirt InstancedMesh of the faded kinds (same instance order). */
  readonly attr: THREE.InstancedBufferAttribute;
  private cur: Float32Array;
  private dir: { x: number; y: number; z: number };

  constructor(private tiles: WallTile[], private cfg: FadeConfig, yawDeg: number, pitchDeg: number) {
    this.cur = new Float32Array(tiles.length).fill(1);
    this.attr = new THREE.InstancedBufferAttribute(this.cur, 1);
    this.dir = cameraDir(yawDeg, pitchDeg);
  }

  /** Move each tile's alpha toward 1, or toward `alpha` if it hides Santa at (x, z). */
  update(dt: number, x: number, z: number): void {
    const k = 1 - Math.exp(-this.cfg.rate * dt);
    let changed = false;
    this.tiles.forEach((t, i) => {
      // Hidden = his legs or torso are behind the wall (his head may still clear a knee-high one).
      const hidden = HEIGHTS.some((k) => occludes(t, x, this.cfg.targetHeight * k, z, this.dir, this.cfg.pad));
      const goal = hidden ? this.cfg.alpha : 1;
      const v = this.cur[i]!;
      if (Math.abs(goal - v) < 1e-3) {
        if (v !== goal) {
          this.cur[i] = goal;
          changed = true;
        }
        return;
      }
      this.cur[i] = v + (goal - v) * k;
      changed = true;
    });
    if (changed) this.attr.needsUpdate = true;
  }

  get alphas(): Float32Array {
    return this.cur;
  }
}

/** A Lambert material whose alpha is multiplied by the per-instance `aFade` attribute. */
export function fadeable(base: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  const m = base.clone();
  m.transparent = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
  };
  return m;
}
