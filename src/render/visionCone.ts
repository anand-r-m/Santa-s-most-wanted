import * as THREE from 'three';
import { raycast, type SightGrid } from '../world/sight';
import type { EnemiesConfig } from '../entities/enemies/enemyConfig';

export interface ConeShape {
  range: number;
  /** Full angle, degrees. */
  angleDeg: number;
  nearRadius: number;
}

/**
 * A watcher's vision drawn on the ground: a fan clipped by line of sight (houses and trees cut shadows
 * into it) plus the small 360° near circle behind, with a brighter edge strip. Danger cyan when calm,
 * lerps to amber as awareness builds, red when spotted; the edge pulses while Santa is inside.
 */
export class VisionConeMesh {
  readonly root = new THREE.Group();
  private fill: THREE.Mesh;
  private edge: THREE.Mesh;
  private fillMat: THREE.MeshBasicMaterial;
  private edgeMat: THREE.MeshBasicMaterial;
  private fillPos: Float32Array;
  private edgePos: Float32Array;
  private rim: number;
  private col = new THREE.Color();
  private idle: THREE.Color;
  private build: THREE.Color;
  private spot: THREE.Color;

  constructor(private grid: SightGrid, private cfg: EnemiesConfig['cone']) {
    const R = (this.rim = cfg.segments + cfg.backSegments);
    this.fillPos = new Float32Array((R + 1) * 3);
    this.edgePos = new Float32Array(R * 2 * 3);
    const fi: number[] = [];
    const ei: number[] = [];
    for (let k = 0; k < R; k++) {
      const n = (k + 1) % R;
      fi.push(0, 1 + n, 1 + k);
      ei.push(2 * k, 2 * n, 2 * k + 1, 2 * n, 2 * n + 1, 2 * k + 1);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.fillPos, 3));
    fg.setIndex(fi);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(this.edgePos, 3));
    eg.setIndex(ei);
    const mk = (opacity: number) =>
      new THREE.MeshBasicMaterial({ color: cfg.idleColor, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    this.fillMat = mk(cfg.fillOpacity);
    this.edgeMat = mk(cfg.edgeOpacity);
    this.fill = new THREE.Mesh(fg, this.fillMat);
    this.edge = new THREE.Mesh(eg, this.edgeMat);
    for (const m of [this.fill, this.edge]) {
      m.frustumCulled = false;
      m.renderOrder = 2;
      m.castShadow = m.receiveShadow = false;
    }
    this.root.add(this.fill, this.edge);
    this.root.name = 'vision-cone';
    this.idle = new THREE.Color(cfg.idleColor);
    this.build = new THREE.Color(cfg.buildColor);
    this.spot = new THREE.Color(cfg.spottedColor);
  }

  /** Re-clip against the grid and colour it. Cheap: ~35 short grid rays. */
  update(x: number, z: number, facing: number, shape: ConeShape, awareness: number, spotted: boolean, inside: boolean, t: number): void {
    const { segments: S, backSegments: B, edgeWidth } = this.cfg;
    const half = (shape.angleDeg / 2) * (Math.PI / 180);
    const fp = this.fillPos, ep = this.edgePos;
    fp[0] = fp[1] = fp[2] = 0;
    for (let k = 0; k < this.rim; k++) {
      let a: number, r: number;
      if (k <= S) {
        a = -half + (2 * half * k) / S;
        r = shape.range;
      } else {
        a = half + ((Math.PI * 2 - 2 * half) * (k - S)) / B;
        r = shape.nearRadius;
      }
      const sx = Math.sin(a), sz = Math.cos(a);
      const wa = facing + a;
      const d = r > 0.01 ? raycast(this.grid, x, z, Math.sin(wa), Math.cos(wa), r) : 0;
      fp.set([sx * d, 0, sz * d], 3 + k * 3);
      const di = Math.max(0, d - edgeWidth);
      ep.set([sx * d, 0.002, sz * d, sx * di, 0.002, sz * di], k * 6);
    }
    (this.fill.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.edge.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.root.position.set(x, this.cfg.y, z);
    this.root.rotation.y = facing;

    if (spotted) this.col.copy(this.spot);
    else this.col.copy(this.idle).lerp(this.build, Math.min(1, awareness * 1.4));
    this.fillMat.color.copy(this.col);
    this.edgeMat.color.copy(this.col);
    const pulse = inside ? 0.55 + 0.45 * Math.sin(t * Math.PI * 2 * this.cfg.pulseHz) : 1;
    this.edgeMat.opacity = this.cfg.edgeOpacity * pulse;
    this.fillMat.opacity = this.cfg.fillOpacity * (inside ? 1.25 : 1);
  }

  /** Current tint (idle / building / spotted), so a lamp's beam can match the ground cone. */
  get color(): THREE.Color {
    return this.col;
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }

  /** Dim (a triggered trap rearming). */
  set dim(v: boolean) {
    this.fillMat.opacity *= v ? 0.3 : 1;
    this.edgeMat.opacity *= v ? 0.3 : 1;
  }

  dispose(): void {
    this.fill.geometry.dispose();
    this.edge.geometry.dispose();
    this.fillMat.dispose();
    this.edgeMat.dispose();
    this.root.removeFromParent();
  }
}
