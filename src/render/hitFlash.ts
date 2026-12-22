import * as THREE from 'three';

/**
 * White hit flash for a model: clones the model's materials on first use (instances share them) and lifts their
 * emissive toward white. `set(0)` restores the original look. Materials without an emissive channel are skipped.
 */
export class HitFlash {
  private mats: { mat: THREE.MeshStandardMaterial; color: THREE.Color; intensity: number }[] | null = null;
  private level = 0;

  constructor(private root: THREE.Object3D) {}

  private init(): NonNullable<HitFlash['mats']> {
    const out: NonNullable<HitFlash['mats']> = [];
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.outline) return; // cloning the outline material loses its shader patch
      const clone = (mat: THREE.Material) => {
        const c = mat.clone() as THREE.MeshStandardMaterial;
        if (c.emissive) out.push({ mat: c, color: c.emissive.clone(), intensity: c.emissiveIntensity });
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(clone) : clone(m.material);
    });
    return out;
  }

  set(k: number): void {
    if (k <= 0 && this.level <= 0) return;
    this.mats ??= this.init();
    this.level = k;
    for (const m of this.mats) {
      m.mat.emissive.copy(m.color).lerp(WHITE, k);
      m.mat.emissiveIntensity = m.intensity + k * 1.2;
    }
  }

  dispose(): void {
    for (const m of this.mats ?? []) m.mat.dispose();
    this.mats = null;
  }
}

const WHITE = new THREE.Color(1, 1, 1);
