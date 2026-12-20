import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CameraRig } from '../../render/cameraRig';
import type { GameContext } from '../Scene';

export type CamMode = 'game' | 'orbit';

/**
 * Gallery cameras. 'game' = the real CameraRig (same ortho iso camera, pitch, yaw and zoom as gameplay;
 * WASD/arrows pan along the row). 'orbit' = free OrbitControls camera for inspecting models.
 */
export class GalleryCameras {
  readonly rig: CameraRig;
  readonly orbitCam = new THREE.OrthographicCamera();
  private controls: OrbitControls;
  mode: CamMode = 'game';
  private offResize: () => void;

  constructor(private ctx: GameContext, start: THREE.Vector3) {
    this.rig = new CameraRig(ctx.config.camera, ctx.mobile);
    this.rig.snap(start.x, start.z);
    this.controls = new OrbitControls(this.orbitCam, ctx.view.canvas);
    this.controls.enableDamping = true;
    this.controls.screenSpacePanning = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minZoom = 0.25;
    this.controls.maxZoom = 6;
    this.controls.enabled = false;
    this.offResize = ctx.view.onResize((w, h) => {
      this.rig.resize(w, h);
      const vh = ctx.mobile ? ctx.config.camera.viewHeightMobile : ctx.config.camera.viewHeight;
      Object.assign(this.orbitCam, { left: (-vh * w) / h / 2, right: (vh * w) / h / 2, top: vh / 2, bottom: -vh / 2, near: 0.1, far: ctx.config.camera.distance * 3 });
      this.orbitCam.updateProjectionMatrix();
    });
  }

  get active(): THREE.Camera {
    return this.mode === 'game' ? this.rig.camera : this.orbitCam;
  }

  /** Point the cameras look at (also drives the shadow frustum). */
  get focus(): THREE.Vector3 {
    return this.mode === 'game' ? this.rig.focus : this.controls.target;
  }

  setMode(mode: CamMode): void {
    if (mode === this.mode) return;
    const c = this.ctx.config.camera;
    if (mode === 'orbit') {
      const f = this.rig.focus;
      const pitch = THREE.MathUtils.degToRad(c.pitchDeg);
      const yaw = THREE.MathUtils.degToRad(c.yawDeg);
      this.orbitCam.position.set(f.x + Math.sin(yaw) * Math.cos(pitch) * c.distance, f.y + Math.sin(pitch) * c.distance, f.z + Math.cos(yaw) * Math.cos(pitch) * c.distance);
      this.orbitCam.zoom = 1;
      this.orbitCam.updateProjectionMatrix();
      this.controls.target.copy(f);
      this.controls.update();
    } else {
      this.rig.snap(this.controls.target.x, this.controls.target.z);
    }
    this.mode = mode;
    this.controls.enabled = mode === 'orbit';
  }

  update(dt: number): void {
    if (this.mode === 'orbit') {
      this.controls.update();
      return;
    }
    const a = this.ctx.input.axis();
    if (a.x || a.y) {
      const sp = this.ctx.config.debug.flySpeed * dt;
      this.rig.follow(this.rig.focus.x + this.rig.right.x * a.x * sp + this.rig.forward.x * a.y * sp, this.rig.focus.z + this.rig.right.z * a.x * sp + this.rig.forward.z * a.y * sp);
    }
    this.rig.update(dt);
  }

  dispose(): void {
    this.offResize();
    this.controls.dispose();
  }
}
