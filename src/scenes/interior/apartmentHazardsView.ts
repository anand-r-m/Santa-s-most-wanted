/**
 * Renders and updates apartment interior hazards (cat + smart speaker) inside InteriorScene.
 * Reuses the existing `noise:emitted` bus event so the parent reacts naturally without coupling.
 */
import * as THREE from 'three';
import type { EventBus } from '../../core/events';
import type { AssetRegistry } from '../../core/assets/registry';
import type { RoomTemplate } from '../../world/roomTemplate';
import type { WorldPops } from '../../ui/worldTags';
import { CatHazard, SmartSpeakerHazard, DEFAULT_SPEAKER_CONFIG } from '../../systems/apartmentHazards';
import { PAL } from '../../render/procedural/kit';

export class ApartmentHazardsView {
  readonly root = new THREE.Group();
  private cats: { logic: CatHazard; mesh: THREE.Object3D }[] = [];
  private speakers: { logic: SmartSpeakerHazard; mesh: THREE.Object3D; ring: THREE.Mesh }[] = [];
  private cleanups: (() => void)[] = [];

  constructor(private bus: EventBus, room: RoomTemplate, assets: AssetRegistry, private pops: WorldPops, isSolid: (tx: number, tz: number) => boolean = () => false) {
    this.root.name = 'apartment-hazards';

    for (const [tx, tz] of room.cats) {
      const logic = new CatHazard(tx + 0.5, tz + 0.5, undefined, isSolid);
      const inst = assets.create('house_cat');
      inst.root.position.set(logic.x, 0, logic.z);
      this.root.add(inst.root);
      this.cats.push({ logic, mesh: inst.root });
    }

    const ringGeo = new THREE.RingGeometry(
      DEFAULT_SPEAKER_CONFIG.listenRadius - 0.1,
      DEFAULT_SPEAKER_CONFIG.listenRadius,
      36,
    ).rotateX(-Math.PI / 2);

    for (const [tx, tz] of room.speakers) {
      const logic = new SmartSpeakerHazard(tx + 0.5, tz + 0.5);
      const inst = assets.create('smart_speaker');
      inst.root.position.set(logic.x, 0, logic.z);
      const ringMat = new THREE.MeshBasicMaterial({
        color: PAL.dangerCyan,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(logic.x, 0.04, logic.z);
      this.root.add(inst.root, ring);
      this.speakers.push({ logic, mesh: inst.root, ring });
    }

    if (this.speakers.length > 0) {
      this.cleanups.push(
        bus.on('noise:emitted', (n) => {
          for (const sp of this.speakers) {
            const trig = sp.logic.hear(n);
            if (trig) {
              this.pops.show(`"${trig.announce}!"`, sp.logic.x, 1.5, sp.logic.z);
              bus.emit('audio:play', { id: 'speaker_detected', at: { x: sp.logic.x, z: sp.logic.z } });
              bus.emit('noise:emitted', trig.noise);
            }
          }
        }),
      );
    }
  }

  update(dt: number, t: number, santaX: number, santaZ: number, santaActive: boolean): void {
    for (const c of this.cats) {
      const noise = c.logic.update(dt, santaX, santaZ, santaActive);
      c.mesh.position.set(c.logic.x, 0, c.logic.z);
      c.mesh.rotation.y = c.logic.facing;
      const fn = c.mesh.userData.update as ((dt: number, t: number) => void) | undefined;
      if (fn) fn(dt, t);
      if (noise) {
        this.pops.show('MEOW!', c.logic.x, 1.0, c.logic.z);
        this.bus.emit('audio:play', { id: 'meow', at: { x: c.logic.x, z: c.logic.z } });
        this.bus.emit('noise:emitted', noise);
      }
    }

    for (const sp of this.speakers) {
      sp.logic.update(dt);
      const m = sp.ring.material as THREE.MeshBasicMaterial;
      if (sp.logic.alerted) {
        m.color.setHex(PAL.santaRed);
        m.opacity = 0.55 + Math.sin(t * 14) * 0.25;
      } else {
        m.color.setHex(PAL.dangerCyan);
        m.opacity = 0.16 + Math.sin(t * 2.5) * 0.08 * sp.logic.glow;
      }
    }
  }

  dispose(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.root.removeFromParent();
  }
}
