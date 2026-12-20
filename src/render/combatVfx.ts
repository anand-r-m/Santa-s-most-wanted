import * as THREE from 'three';
import type { Bomb, Snowball } from '../systems/combat/projectiles';
import { bombPose } from '../systems/combat/projectiles';
import type { Cloud } from '../systems/combat/clouds';
import { Puffs } from './particles/puffs';
import { Sparkles } from './particles/sparkles';

const SNOW_Y = 0.9;
const CLOUD_BLOBS = 7;

interface Ring { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; max: number; radius: number }

/**
 * All combat effects that are not tied to one enemy: snowballs with a trail and splat, the lobbed coal bomb, the
 * black dust cloud, shockwave rings, the candy-cane swing arc and the gift-wrap ribbon burst. Particle counts are
 * small (mobile): trail/splat share one 40-puff pool, coal puffs another, ribbons three 20-piece sparkle pools.
 */
export class CombatVfx {
  readonly root = new THREE.Group();
  private snowPuffs = new Puffs(40, 0xffffff);
  private coalPuffs = new Puffs(40, 0x1c1c22);
  private ribbons = [new Sparkles('#D6342E', 0.12, 0.8, 20), new Sparkles('#2E9E5B', 0.12, 0.8, 20), new Sparkles('#F2C94C', 0.12, 0.8, 20)];
  private ballGeo = new THREE.SphereGeometry(0.17, 8, 6);
  private ballMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private balls: THREE.Mesh[] = [];
  private bombMesh: THREE.Mesh;
  private bombMeshes: THREE.Mesh[] = [];
  private blobGeo = new THREE.IcosahedronGeometry(1, 1);
  private blobMat = new THREE.MeshBasicMaterial({ color: 0x15151b, transparent: true, opacity: 0.88, depthWrite: false });
  private cloudGroups = new Map<Cloud, THREE.Group>();
  private rings: Ring[] = [];
  private ringGeo = new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2);
  private arc: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; geo: THREE.BufferGeometry; t: number } | null = null;
  private trailT = 0;

  constructor() {
    this.root.name = 'combat-vfx';
    this.bombMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0x15151b }));
    this.bombMeshes.push(this.bombMesh);
    this.root.add(this.snowPuffs.mesh, this.coalPuffs.mesh, ...this.ribbons.map((r) => r.mesh));
    this.snowPuffs.mesh.renderOrder = 3;
    this.coalPuffs.mesh.renderOrder = 3;
  }

  /** Snowball + bomb meshes follow the simulation lists. */
  syncProjectiles(balls: readonly Snowball[], bombs: readonly Bomb[], dt: number): void {
    this.trailT -= dt;
    const trail = this.trailT <= 0;
    if (trail) this.trailT = 0.05;
    while (this.balls.length < balls.length) {
      const m = new THREE.Mesh(this.ballGeo, this.ballMat);
      this.balls.push(m);
      this.root.add(m);
    }
    this.balls.forEach((m, i) => {
      const b = balls[i];
      m.visible = !!b;
      if (!b) return;
      m.position.set(b.x, SNOW_Y, b.z);
      if (trail) this.snowPuffs.emit(b.x, b.z, 1, 0, 0, SNOW_Y - 0.15);
    });
    while (this.bombMeshes.length < bombs.length) {
      const m = new THREE.Mesh(this.bombMesh.geometry, this.bombMesh.material);
      this.bombMeshes.push(m);
      this.root.add(m);
    }
    this.bombMeshes.forEach((m, i) => {
      const b = bombs[i];
      m.visible = !!b;
      if (!b) return;
      const p = bombPose(b);
      m.position.set(p.x, p.y, p.z);
      if (m.parent !== this.root) this.root.add(m);
    });
  }

  splat(x: number, z: number): void {
    this.snowPuffs.emit(x, z, 6, 0, 0, SNOW_Y - 0.3);
  }

  coalPoof(x: number, z: number): void {
    this.coalPuffs.emit(x, z, 14, 0, 0, 0.2);
  }

  ribbonBurst(x: number, z: number): void {
    for (const r of this.ribbons) r.burst(x, 0.7, z, 8);
    this.snowPuffs.emit(x, z, 6, 0, 0, 0.3);
  }

  /** Expanding ground ring (shockwave). */
  ring(x: number, z: number, radius: number, color: string, seconds: number): void {
    let r = this.rings.find((q) => q.t >= q.max);
    if (!r) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.renderOrder = 2;
      this.root.add(mesh);
      r = { mesh, mat, t: 1, max: 1, radius };
      this.rings.push(r);
    }
    r.mat.color.set(color);
    r.t = 0;
    r.max = seconds;
    r.radius = radius;
    r.mesh.position.set(x, 0.12, z);
    r.mesh.visible = true;
  }

  /** Candy-cane swing: a flat fan in front of Santa that fades fast. */
  swing(x: number, z: number, facing: number, range: number, arcDeg: number, combo: number): void {
    if (!this.arc) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      mesh.renderOrder = 2;
      this.root.add(mesh);
      this.arc = { mesh, mat, geo: mesh.geometry, t: 1 };
    }
    const a = this.arc;
    a.geo.dispose();
    const half = (arcDeg * Math.PI) / 360;
    a.mesh.geometry = a.geo = new THREE.CircleGeometry(range, 14, -half, half * 2).rotateX(-Math.PI / 2);
    a.mat.color.set(combo >= 3 ? '#F2C94C' : '#E8F0FF');
    a.mesh.position.set(x, 0.3, z);
    a.mesh.rotation.y = facing - Math.PI / 2;
    a.t = 0;
    a.mesh.visible = true;
  }

  private syncClouds(clouds: readonly Cloud[], t: number, fade: number): void {
    for (const [c, g] of this.cloudGroups) {
      if (!clouds.includes(c)) {
        g.removeFromParent();
        this.cloudGroups.delete(c);
      }
    }
    for (const c of clouds) {
      let g = this.cloudGroups.get(c);
      if (!g) {
        g = new THREE.Group();
        for (let i = 0; i < CLOUD_BLOBS; i++) g.add(new THREE.Mesh(this.blobGeo, this.blobMat));
        g.position.set(c.x, 0, c.z);
        this.root.add(g);
        this.cloudGroups.set(c, g);
      }
      const k = fade > 0 ? Math.min(1, c.left / fade) : 1;
      const grow = Math.min(1, (c.total - c.left) / 0.3);
      g.children.forEach((m, i) => {
        const a = (i / CLOUD_BLOBS) * Math.PI * 2 + i * 0.7;
        const d = i === 0 ? 0 : c.radius * (0.35 + 0.4 * ((i * 37) % 10) / 10) * grow;
        const s = c.radius * (0.42 + 0.1 * Math.sin(t * 1.6 + i)) * grow * (0.4 + 0.6 * k);
        m.position.set(Math.cos(a) * d, 0.55 + 0.15 * Math.sin(t * 1.3 + i * 2), Math.sin(a) * d);
        m.scale.setScalar(Math.max(0.01, s));
      });
    }
  }

  update(dt: number, t: number, clouds: readonly Cloud[], cloudFade: number): void {
    this.snowPuffs.update(dt);
    this.coalPuffs.update(dt);
    for (const r of this.ribbons) r.update(dt);
    this.syncClouds(clouds, t, cloudFade);
    for (const r of this.rings) {
      if (r.t >= r.max) {
        r.mesh.visible = false;
        continue;
      }
      r.t += dt;
      const k = Math.min(1, r.t / r.max);
      r.mesh.scale.setScalar(Math.max(0.05, r.radius * (1 - (1 - k) * (1 - k))));
      r.mat.opacity = (1 - k) * 0.9;
    }
    const a = this.arc;
    if (a && a.t < 0.18) {
      a.t += dt;
      a.mat.opacity = Math.max(0, 0.55 * (1 - a.t / 0.18));
      a.mesh.visible = a.t < 0.18;
    }
  }

  dispose(): void {
    this.snowPuffs.dispose();
    this.coalPuffs.dispose();
    for (const r of this.ribbons) r.dispose();
    this.ballGeo.dispose();
    this.ballMat.dispose();
    this.bombMesh.geometry.dispose();
    (this.bombMesh.material as THREE.Material).dispose();
    this.blobGeo.dispose();
    this.blobMat.dispose();
    this.ringGeo.dispose();
    for (const r of this.rings) r.mat.dispose();
    if (this.arc) {
      this.arc.geo.dispose();
      this.arc.mat.dispose();
    }
    this.root.removeFromParent();
  }
}
