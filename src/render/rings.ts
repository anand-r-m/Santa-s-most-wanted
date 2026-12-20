/** Flat floor rings: solid or dashed. Cyan = can hear/see you (noise), gold = something Santa can use. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Unit-radius ring (scale the mesh to resize). `dashes` 0 = solid. Lies on the XZ plane. */
export function ringGeometry(width: number, dashes = 0, segments = 48): THREE.BufferGeometry {
  const inner = 1 - width, outer = 1;
  let g: THREE.BufferGeometry;
  if (dashes <= 0) g = new THREE.RingGeometry(inner, outer, segments);
  else {
    const step = (Math.PI * 2) / dashes;
    const parts = Array.from({ length: dashes }, (_, i) => new THREE.RingGeometry(inner, outer, 4, 1, i * step, step * 0.55));
    g = mergeGeometries(parts)!;
    for (const p of parts) p.dispose();
  }
  g.rotateX(-Math.PI / 2);
  return g;
}

export function ringMaterial(color: string | number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
}

export function ringMesh(radius: number, color: string | number, opacity: number, width = 0.12, dashes = 0, y = 0.04): THREE.Mesh {
  const m = new THREE.Mesh(ringGeometry(width / Math.max(radius, 0.01), dashes), ringMaterial(color, opacity));
  m.scale.setScalar(radius);
  m.position.y = y;
  m.renderOrder = 2;
  return m;
}

/** Expanding rings for each emitted noise (debug view): grow to the noise radius and fade. */
export class NoiseRings {
  readonly root = new THREE.Group();
  private rings: { mesh: THREE.Mesh; r: number; t: number }[] = [];
  private geo = ringGeometry(0.06);
  constructor(private seconds = 0.7, private color = '#9FF3FF') {
    this.root.name = 'noise-rings';
  }

  add(x: number, z: number, radius: number): void {
    const mesh = new THREE.Mesh(this.geo, ringMaterial(this.color, 0.9));
    mesh.position.set(x, 0.06, z);
    mesh.renderOrder = 3;
    this.root.add(mesh);
    this.rings.push({ mesh, r: radius, t: 0 });
  }

  update(dt: number): void {
    for (const r of this.rings) {
      r.t += dt;
      const u = Math.min(1, r.t / this.seconds);
      r.mesh.scale.setScalar(Math.max(0.05, r.r * (0.3 + 0.7 * u)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - u);
    }
    this.rings = this.rings.filter((r) => {
      if (r.t < this.seconds) return true;
      r.mesh.removeFromParent();
      (r.mesh.material as THREE.Material).dispose();
      return false;
    });
  }

  dispose(): void {
    for (const r of this.rings) (r.mesh.material as THREE.Material).dispose();
    this.rings = [];
    this.geo.dispose();
    this.root.removeFromParent();
  }
}
