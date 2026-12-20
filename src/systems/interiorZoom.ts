/**
 * Interior camera zoom state. Pure logic.
 *   intro: the whole house for `introSeconds` after entering, then a smooth zoom in to Santa
 *          (skipped as soon as the player moves or taps)
 *   follow: close, following Santa
 *   peek:  held button → whole house; release → back to follow
 * `centred` tells the scene to aim the camera at the house centre instead of Santa.
 */
export type ZoomMode = 'intro' | 'follow' | 'peek';

export interface ZoomTiming {
  introSeconds: number;
  /** Exponential approach rate (1/s) of the zoom to its target. */
  zoomRate: number;
}

export class InteriorZoom {
  mode: ZoomMode;
  zoom: number;
  private t = 0;

  constructor(private cfg: ZoomTiming, startZoom: number) {
    this.zoom = startZoom;
    this.mode = cfg.introSeconds > 0 ? 'intro' : 'follow';
  }

  get centred(): boolean {
    return this.mode !== 'follow';
  }

  /** `followZoom` = close view, `wholeZoom` = whole-house view (≤ followZoom). Returns the zoom to apply. */
  update(dt: number, followZoom: number, wholeZoom: number, input: { moved: boolean; peek: boolean }): number {
    this.t += dt;
    if (input.peek) this.mode = 'peek';
    else if (this.mode === 'peek') this.mode = 'follow';
    else if (this.mode === 'intro' && (input.moved || this.t >= this.cfg.introSeconds)) this.mode = 'follow';
    const target = this.mode === 'follow' ? followZoom : Math.min(wholeZoom, followZoom);
    const k = 1 - Math.exp(-this.cfg.zoomRate * dt);
    this.zoom *= Math.pow(target / this.zoom, k);
    return this.zoom;
  }
}
