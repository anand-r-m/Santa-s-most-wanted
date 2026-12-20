import * as THREE from 'three';
import type { DuelEnemyAi } from '../systems/duel/enemyAi';

/**
 * Red ground telegraph for the enemy's current move: a fan for swipes and volleys, a lane for charges and nets.
 * It fills during the windup (so the dodge moment is readable) and flashes on the active frames. Grey when blind.
 */
export class DuelTelegraph {
  readonly root = new THREE.Group();
  private lane: THREE.Mesh;
  private laneFill: THREE.Mesh;
  private fans = new Map<number, { back: THREE.Mesh; fill: THREE.Mesh }>();
  private mats: THREE.MeshBasicMaterial[] = [];
  private geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);

  constructor() {
    this.root.name = 'duel-telegraph';
    this.lane = this.mesh(this.geo, 0.3);
    this.laneFill = this.mesh(this.geo, 0.65);
    this.root.add(this.lane, this.laneFill);
    this.root.visible = false;
  }

  private mesh(geo: THREE.BufferGeometry, op: number): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({ color: 0xd6342e, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    this.mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 2;
    m.visible = false;
    return m;
  }

  private fan(arcDeg: number) {
    let f = this.fans.get(arcDeg);
    if (!f) {
      const half = (arcDeg * Math.PI) / 360;
      const geo = new THREE.CircleGeometry(1, 20, -half, half * 2).rotateX(-Math.PI / 2);
      f = { back: this.mesh(geo, 0.3), fill: this.mesh(geo, 0.65) };
      this.root.add(f.back, f.fill);
      this.fans.set(arcDeg, f);
    }
    return f;
  }

  update(ai: DuelEnemyAi, blind: boolean, t: number): void {
    const m = ai.move;
    const on = !!m && (ai.state === 'windup' || ai.state === 'active');
    this.root.visible = on;
    if (!on || !m) return;
    for (const x of this.lane.parent!.children) x.visible = false;
    const k = ai.state === 'windup' ? ai.windupProgress : 1;
    const hot = ai.state === 'active' ? 1 : 0;
    const col = blind ? 0x8fa8d8 : 0xd6342e;
    for (const mat of this.mats) mat.color.setHex(col);
    this.root.position.set(ai.x, 0.1, ai.z);
    if (m.kind === 'charge' || m.kind === 'net') {
      const len = m.kind === 'charge' ? m.speed * m.active : Math.min(m.range, 10);
      const w = (m.kind === 'charge' ? m.hitRadius : m.projectileRadius) * 2;
      for (const [mesh, f] of [[this.lane, 1], [this.laneFill, k]] as const) {
        mesh.visible = true;
        mesh.rotation.y = Math.atan2(ai.dx, ai.dz);
        mesh.scale.set(w, 1, len * f);
      }
    } else {
      const f = this.fan(m.kind === 'swipe' ? m.arcDeg : Math.max(m.fanDeg, 8));
      const r = m.kind === 'swipe' ? m.reach : Math.min(m.range, 8);
      const yaw = m.kind === 'swipe' ? ai.facing : Math.atan2(ai.dx, ai.dz);
      for (const [mesh, s] of [[f.back, 1], [f.fill, k]] as const) {
        mesh.visible = true;
        mesh.rotation.y = yaw - Math.PI / 2;
        mesh.scale.setScalar(Math.max(0.05, r * s));
      }
    }
    const pulse = 0.55 + 0.25 * Math.sin(t * 30) + hot * 0.2;
    (this.laneFill.material as THREE.MeshBasicMaterial).opacity = pulse;
    for (const f of this.fans.values()) (f.fill.material as THREE.MeshBasicMaterial).opacity = pulse;
  }

  dispose(): void {
    this.geo.dispose();
    for (const f of this.fans.values()) {
      f.back.geometry.dispose();
    }
    for (const m of this.mats) m.dispose();
    this.root.removeFromParent();
  }
}
