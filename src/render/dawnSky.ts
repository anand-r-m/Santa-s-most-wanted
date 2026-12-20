import * as THREE from 'three';
import type { LightRig } from './lighting';
import type { DawnLook } from '../systems/deliveryConfig';

const col = (c: string) => new THREE.Color(c);

/**
 * Night → dawn as a COLOUR shift (exposure and bloom are never touched; total light stays ≤ ~1.3× night).
 * set(0) = the preset as loaded, set(1) = full dawn. Also tints the snow floor + flakes and dims the window glow.
 */
export class DawnSky {
  private base: {
    bg: THREE.Color; fog: THREE.Color | null; sky: THREE.Color; ground: THREE.Color; moon: THREE.Color; fill: THREE.Color;
    hemiI: number; moonI: number; fillI: number; dir: THREE.Vector3;
  };
  private look: { mid: THREE.Color; bg: THREE.Color; fog: THREE.Color; sky: THREE.Color; ground: THREE.Color; moon: THREE.Color; fill: THREE.Color; dir: THREE.Vector3 };
  private snowMats: { mat: THREE.MeshLambertMaterial; base: THREE.Color }[] = [];
  private flakes: { mat: THREE.PointsMaterial; base: THREE.Color } | null = null;
  private windows: { mat: THREE.MeshLambertMaterial; base: number }[] = [];
  private snowTo: THREE.Color;
  private flakesTo: THREE.Color;
  private tmp = new THREE.Color();
  private k = -1;

  constructor(private scene: THREE.Scene, private rig: LightRig, private cfg: DawnLook) {
    this.base = {
      bg: (scene.background as THREE.Color).clone(),
      fog: scene.fog ? scene.fog.color.clone() : null,
      sky: rig.hemi.color.clone(), ground: rig.hemi.groundColor.clone(),
      moon: rig.moon.color.clone(), fill: rig.fill.color.clone(),
      hemiI: rig.hemi.intensity, moonI: rig.moon.intensity, fillI: rig.fill.intensity,
      dir: rig.dir.clone(),
    };
    this.look = {
      mid: col(cfg.backgroundMid), bg: col(cfg.background), fog: col(cfg.fog), sky: col(cfg.hemiSky), ground: col(cfg.hemiGround),
      moon: col(cfg.moon), fill: col(cfg.fill),
      // Same distance as the night light, lower angle.
      dir: new THREE.Vector3(...cfg.moonDir).normalize().multiplyScalar(this.base.dir.length()),
    };
    this.snowTo = col(cfg.snow);
    this.flakesTo = col(cfg.flakes);
    const seen = new Set<THREE.Material>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (o.name === 'floor:snow' && (m as THREE.InstancedMesh).isInstancedMesh) {
        const mat = m.material as THREE.MeshLambertMaterial;
        this.snowMats.push({ mat, base: mat.color.clone() });
      } else if (o.name === 'snow' && (o as THREE.Points).isPoints) {
        const mat = (o as THREE.Points).material as THREE.PointsMaterial;
        this.flakes = { mat, base: mat.color.clone() };
      } else if (o.name === 'window-glow' && m.isMesh) {
        const mat = m.material as THREE.MeshLambertMaterial;
        if (!seen.has(mat)) {
          seen.add(mat);
          this.windows.push({ mat, base: mat.emissiveIntensity });
        }
      }
    });
  }

  set(k: number): void {
    if (k === this.k || (Math.abs(k - this.k) < 0.002 && k !== 0 && k !== 1)) return;
    this.k = k;
    const b = this.base;
    const l = this.look;
    const bg = this.scene.background as THREE.Color;
    if (k < 0.5) bg.lerpColors(b.bg, l.mid, k * 2);
    else bg.lerpColors(l.mid, l.bg, (k - 0.5) * 2);
    if (this.scene.fog && b.fog) this.scene.fog.color.lerpColors(b.fog, l.fog, k);
    this.rig.hemi.color.lerpColors(b.sky, l.sky, k);
    this.rig.hemi.groundColor.lerpColors(b.ground, l.ground, k);
    this.rig.moon.color.lerpColors(b.moon, l.moon, k);
    this.rig.fill.color.lerpColors(b.fill, l.fill, k);
    this.rig.hemi.intensity = b.hemiI * (1 + (this.cfg.hemiMul - 1) * k);
    this.rig.moon.intensity = b.moonI * (1 + (this.cfg.moonMul - 1) * k);
    this.rig.fill.intensity = b.fillI * (1 + (this.cfg.fillMul - 1) * k);
    this.rig.dir.lerpVectors(b.dir, l.dir, k);
    for (const s of this.snowMats) s.mat.color.copy(this.tmp.lerpColors(s.base, this.snowTo, k));
    if (this.flakes) this.flakes.mat.color.lerpColors(this.flakes.base, this.flakesTo, k);
    for (const w of this.windows) w.mat.emissiveIntensity = w.base * (1 + (this.cfg.windowMul - 1) * k);
  }
}
