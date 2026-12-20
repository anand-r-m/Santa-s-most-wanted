import * as THREE from 'three';
import type { LightRig } from './lighting';
import type { DawnLook } from '../systems/deliveryConfig';

/** Lerps the night lighting toward the dawn look. set(0) = the preset as loaded, set(1) = full dawn. */
export class DawnSky {
  private base: {
    bg: THREE.Color; fog: THREE.Color | null; sky: THREE.Color; ground: THREE.Color; moon: THREE.Color; fill: THREE.Color;
    hemiI: number; moonI: number; fillI: number;
  };
  private look: Record<'bg' | 'fog' | 'sky' | 'ground' | 'moon' | 'fill', THREE.Color>;
  private k = 0;

  constructor(private scene: THREE.Scene, private rig: LightRig, private cfg: DawnLook) {
    this.base = {
      bg: (scene.background as THREE.Color).clone(),
      fog: scene.fog ? scene.fog.color.clone() : null,
      sky: rig.hemi.color.clone(), ground: rig.hemi.groundColor.clone(),
      moon: rig.moon.color.clone(), fill: rig.fill.color.clone(),
      hemiI: rig.hemi.intensity, moonI: rig.moon.intensity, fillI: rig.fill.intensity,
    };
    this.look = {
      bg: new THREE.Color(cfg.background), fog: new THREE.Color(cfg.fog), sky: new THREE.Color(cfg.hemiSky),
      ground: new THREE.Color(cfg.hemiGround), moon: new THREE.Color(cfg.moon), fill: new THREE.Color(cfg.fill),
    };
  }

  set(k: number): void {
    if (Math.abs(k - this.k) < 0.002 && k !== 0 && k !== 1) return;
    this.k = k;
    const b = this.base;
    (this.scene.background as THREE.Color).lerpColors(b.bg, this.look.bg, k);
    if (this.scene.fog && b.fog) this.scene.fog.color.lerpColors(b.fog, this.look.fog, k);
    this.rig.hemi.color.lerpColors(b.sky, this.look.sky, k);
    this.rig.hemi.groundColor.lerpColors(b.ground, this.look.ground, k);
    this.rig.moon.color.lerpColors(b.moon, this.look.moon, k);
    this.rig.fill.color.lerpColors(b.fill, this.look.fill, k);
    this.rig.hemi.intensity = b.hemiI * (1 + (this.cfg.hemiMul - 1) * k);
    this.rig.moon.intensity = b.moonI * (1 + (this.cfg.moonMul - 1) * k);
    this.rig.fill.intensity = b.fillI * (1 + (this.cfg.fillMul - 1) * k);
  }
}
