/**
 * Interior camera control: zoom state (intro on the whole house → follow Santa; hold Tab / MAP to peek at the
 * whole house) and the aim (house centre, or Santa with look-ahead clamped to the house). Values: interior.json.
 */
import type { GameContext } from '../Scene';
import type { CameraRig } from '../../render/cameraRig';
import type { Player } from '../../entities/player';
import { clampAxis } from '../../entities/cameraFollow';
import { fitZoom } from '../../render/cameraFit';
import { INTERIOR } from '../../systems/interiorData';
import { InteriorZoom } from '../../systems/interiorZoom';
import type { RoomTemplate } from '../../world/roomTemplate';

export class InteriorCamera {
  private zoom: InteriorZoom | null = null;
  private view = { w: 1, h: 1 };
  private fitZ = 1;
  private applied = 0;
  private tapped = false;
  private lookX = 0;
  private lookZ = 0;
  private onTap = () => (this.tapped = true);

  constructor(private ctx: GameContext, private rig: CameraRig, private room: RoomTemplate) {
    window.addEventListener('pointerdown', this.onTap);
  }

  /** Begin on the whole-house view (call once the first resize has run). */
  start(): void {
    this.zoom = new InteriorZoom(INTERIOR.camera, this.fitZ);
    this.apply(this.fitZ);
  }

  private baseView(): number {
    const cam = this.ctx.config.camera;
    return this.ctx.mobile ? cam.viewHeightMobile : cam.viewHeight;
  }

  /** The whole house zoom for this screen; the follow zoom is `camera.zoom`. */
  resize(w: number, h: number): void {
    const cam = this.ctx.config.camera, t = this.room;
    this.view = { w, h };
    this.fitZ = fitZoom({ w: t.w, h: t.h, wallHeight: INTERIOR.walls.backHeight, pitchDeg: cam.pitchDeg, yawDeg: cam.yawDeg, viewHeight: this.baseView(), aspect: w / h, margin: INTERIOR.camera.fitMargin }, INTERIOR.camera.zoom);
    if (this.zoom) this.apply(this.zoom.zoom);
  }

  private apply(z: number): void {
    this.applied = z;
    this.rig.setViewHeight(this.baseView() / z, this.view.w, this.view.h);
  }

  update(dt: number, pl: Player): void {
    const C = INTERIOR.camera, input = this.ctx.input, a = input.axis();
    const moved = Math.hypot(a.x, a.y) > 0.05 || this.tapped;
    this.tapped = false;
    const zc = this.zoom!;
    const z = zc.update(dt, C.zoom, this.fitZ, { moved, peek: input.isDown('peek') });
    if (Math.abs(z - this.applied) > 1e-4) this.apply(z);
    if (zc.centred) return this.rig.follow(this.room.w / 2, this.room.h / 2);
    const k = 1 - Math.exp(-C.lookAheadRate * dt);
    const sp = Math.max(pl.motion.speed, 1e-6), f = Math.min(1, sp / this.ctx.config.player.runSpeed);
    this.lookX += ((pl.vx / sp) * f * C.lookAhead - this.lookX) * k;
    this.lookZ += ((pl.vz / sp) * f * C.lookAhead - this.lookZ) * k;
    this.rig.follow(clampAxis(pl.x + this.lookX, this.room.w, C.boundsMargin), clampAxis(pl.z + this.lookZ, this.room.h, C.boundsMargin));
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.onTap);
  }
}
