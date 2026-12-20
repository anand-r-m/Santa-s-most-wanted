import * as THREE from 'three';
import type { Enemy } from '../entities/enemies/enemy';

/** Red ground lane in front of a winding-up tax agent: where the dash will go. Fills and brightens during the windup. */
export class LungeMarkers {
  readonly root = new THREE.Group();
  private geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  private items = new Map<string, { group: THREE.Group; fill: THREE.Mesh; mats: THREE.MeshBasicMaterial[] }>();

  constructor() {
    this.root.name = 'lunge-markers';
  }

  update(enemies: readonly Enemy[], t: number): void {
    for (const e of enemies) {
      const lg = e.lunge;
      if (!lg) continue;
      let it = this.items.get(e.id);
      if (!it) {
        const mk = (op: number) => new THREE.MeshBasicMaterial({ color: 0xd6342e, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
        const back = new THREE.Mesh(this.geo, mk(0.28));
        const fill = new THREE.Mesh(this.geo, mk(0.7));
        for (const m of [back, fill]) m.renderOrder = 2;
        const group = new THREE.Group();
        group.add(back, fill);
        this.root.add(group);
        it = { group, fill, mats: [back.material as THREE.MeshBasicMaterial, fill.material as THREE.MeshBasicMaterial] };
        this.items.set(e.id, it);
      }
      const on = e.active && lg.phase === 'windup';
      it.group.visible = on;
      if (!on) continue;
      const w = e.type.attack!.markerWidth;
      const len = lg.reach;
      it.group.position.set(e.x, 0.1, e.z);
      it.group.rotation.y = Math.atan2(lg.dx, lg.dz);
      it.group.scale.set(w, 1, len);
      it.fill.scale.set(1, 1, Math.max(0.02, lg.windupProgress));
      it.mats[1]!.opacity = 0.55 + 0.25 * Math.sin(t * 30);
    }
  }

  dispose(): void {
    this.geo.dispose();
    for (const it of this.items.values()) for (const m of it.mats) m.dispose();
    this.root.removeFromParent();
  }
}
