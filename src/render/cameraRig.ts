import * as THREE from 'three';
import type { CameraConfig } from '../core/settings';
import { damp } from '../core/time';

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
    const vh = this.viewHeight;
    const aspect = w / h;
    this.camera.left = (-vh * aspect) / 2;
    this.camera.right = (vh * aspect) / 2;
    this.camera.top = vh / 2;
    this.camera.bottom = -vh / 2;
    this.camera.updateProjectionMatrix();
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
    this.kickAmp = Math.max(this.kickAmp, amount);
  }

  update(dt: number): void {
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
    this.camera.lookAt(this.focus.x + jx, this.focus.y, this.focus.z + jz);
  }
}
