import * as THREE from 'three';
import type { CameraConfig } from '../core/settings';
import { damp } from '../core/time';

let reduceMotion: () => boolean = () => false;
/** Settings "Reduce Shake": every camera effect (kick, nudge, zoom pulse) turns itself off. Wired once in main.ts. */
export function setReduceMotion(fn: () => boolean): void {
  reduceMotion = fn;
}

/** Isometric orthographic camera that smoothly follows a target point. */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera();
  readonly focus = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private offset = new THREE.Vector3();
  private viewHeight: number;
  /** Screen-space basis on the ground plane (for converting joystick input to world moves). */
  readonly right = new THREE.Vector3();
  readonly forward = new THREE.Vector3();
  shake = 0;
  /** Combat screen shake: amplitude (m) that decays fast. Use `kick`. */
  private kickAmp = 0;
  /** Landing nudge: metres the view dips, decaying. */
  private nudgeAmp = 0;
  /** Short zoom-in pulse (spotted): `amount` = extra zoom at the peak (0.06 = 6%). */
  private pulse: { t: number; amt: number; inSec: number; outSec: number } | null = null;
  private zoomMul = 1;
  private size = { w: 1, h: 1 };

  constructor(private cfg: CameraConfig, mobile: boolean) {
    this.viewHeight = (mobile ? cfg.viewHeightMobile : cfg.viewHeight) / cfg.zoom;
    const pitch = THREE.MathUtils.degToRad(cfg.pitchDeg);
    const yaw = THREE.MathUtils.degToRad(cfg.yawDeg);
    this.offset.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(cfg.distance);
    // Ground-plane basis: forward = away from the camera, right = screen right.
    this.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.camera.near = 0.1;
    this.camera.far = cfg.distance * 3;
  }

  get distance(): number {
    return this.cfg.distance;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    const vh = this.viewHeight / this.zoomMul;
    const aspect = w / h;
    this.camera.left = (-vh * aspect) / 2;
    this.camera.right = (vh * aspect) / 2;
    this.camera.top = vh / 2;
    this.camera.bottom = -vh / 2;
    this.camera.updateProjectionMatrix();
  }

  /** Is a zoom pulse running (tests). */
  get zoomFactor(): number {
    return this.zoomMul;
  }

  setViewHeight(vh: number, w: number, h: number): void {
    this.viewHeight = vh;
    this.resize(w, h);
  }

  /** Jump straight to a point (no smoothing). */
  snap(x: number, z: number): void {
    this.goal.set(x, 0, z);
    this.focus.copy(this.goal);
    this.apply(0);
  }

  /** `y` lifts the look-at point (the riddle close-up looks up at a chimney). */
  follow(x: number, z: number, y = 0): void {
    this.goal.set(x, y, z);
  }

  /** Keep the camera inside [minX,maxX]×[minZ,maxZ] focus bounds. */
  clamp(minX: number, maxX: number, minZ: number, maxZ: number): void {
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, minX, maxX);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, minZ, maxZ);
  }

  /** Add a shake impulse (metres of jitter at its peak). Keeps the stronger of overlapping kicks. */
  kick(amount: number): void {
    if (!reduceMotion()) this.kickAmp = Math.max(this.kickAmp, amount);
  }

  /** A small downward bump of the view (landing a jump). */
  nudge(amount: number): void {
    if (!reduceMotion()) this.nudgeAmp = Math.max(this.nudgeAmp, amount);
  }

  /** Ease in to `1 + amount` zoom, then ease back out (spotted). */
  pulseZoom(amount: number, inSec: number, outSec: number): void {
    if (!reduceMotion()) this.pulse = { t: 0, amt: amount, inSec, outSec };
  }

  update(dt: number): void {
    if (this.pulse || this.zoomMul !== 1) {
      const p = this.pulse;
      let mul = 1;
      if (p) {
        p.t += dt;
        const k = p.t < p.inSec ? p.t / p.inSec : 1 - (p.t - p.inSec) / p.outSec;
        mul = 1 + p.amt * Math.max(0, k) * Math.max(0, k) * (3 - 2 * Math.max(0, k));
        if (p.t >= p.inSec + p.outSec) { this.pulse = null; mul = 1; }
      }
      if (mul !== this.zoomMul) { this.zoomMul = mul; this.resize(this.size.w, this.size.h); }
    }
    this.nudgeAmp *= Math.exp(-9 * dt);
    if (this.nudgeAmp < 0.003) this.nudgeAmp = 0;
    this.focus.lerp(this.goal, damp(this.cfg.followLerp, dt));
    this.shake = Math.max(0, this.shake - dt);
    this.kickAmp *= Math.exp(-10 * dt);
    if (this.kickAmp < 0.005) this.kickAmp = 0;
    this.apply(dt);
  }

  private apply(_dt: number): void {
    const s = (this.shake > 0 ? this.shake * 0.4 : 0) + this.kickAmp;
    const jx = s ? (Math.random() - 0.5) * s : 0;
    const jz = s ? (Math.random() - 0.5) * s : 0;
    this.camera.position.copy(this.focus).add(this.offset);
    this.camera.position.x += jx;
    this.camera.position.z += jz;
    this.camera.position.y -= this.nudgeAmp;
    this.camera.lookAt(this.focus.x + jx, this.focus.y - this.nudgeAmp, this.focus.z + jz);
  }
}
