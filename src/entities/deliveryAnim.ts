import * as THREE from 'three';
import type { AssetRegistry } from '../core/assets/registry';
import type { EventBus } from '../core/events';
import { disposeObject } from '../render/renderer';
import type { Player } from './player';
import type { DeliveryConfig } from '../systems/deliveryConfig';
import type { MarkerSite } from './targetMarkers';

interface Run {
  site: MarkerSite;
  gift: THREE.Object3D;
  t: number;
  from: THREE.Vector3;
}

/**
 * M3 stand-in for the interior: on delivery:start Santa hops and a gift arcs into the chimney, then
 * delivery:complete is emitted. M5 removes this module (the interior scene handles delivery:start instead).
 */
export class DeliveryAnim {
  private run: Run | null = null;
  private off: () => void;

  constructor(
    private scene: THREE.Scene,
    private player: Player,
    private sites: MarkerSite[],
    private assets: AssetRegistry,
    private cfg: DeliveryConfig,
    private bus: EventBus,
  ) {
    this.off = bus.on('delivery:start', ({ houseId }) => this.begin(houseId));
  }

  get busy(): boolean {
    return this.run !== null;
  }

  private begin(houseId: string): void {
    const site = this.sites.find((s) => s.id === houseId);
    if (!site) {
      this.bus.emit('delivery:complete', { houseId }); // no chimney to show: still count it
      return;
    }
    const a = this.cfg.anim;
    const gift = this.assets.create(a.giftModel).root;
    gift.scale.multiplyScalar(a.giftScale);
    this.scene.add(gift);
    this.player.motion.facing = Math.atan2(site.x - this.player.x, site.z - this.player.z);
    this.run = { site, gift, t: 0, from: new THREE.Vector3(this.player.x, a.giftStartHeight, this.player.z) };
  }

  update(dt: number): void {
    const r = this.run;
    if (!r) return;
    const a = this.cfg.anim;
    r.t += dt;
    // Santa hops during the first phase.
    const hu = Math.min(1, r.t / a.hopSeconds);
    this.player.lift = a.hopHeight * 4 * hu * (1 - hu);
    // The gift arcs from Santa's hands to the chimney mouth, then drops in and shrinks.
    const total = a.hopSeconds + a.dropSeconds;
    const u = Math.min(1, r.t / total);
    const mouthY = r.site.y - a.chimneyDropDepth;
    const p = r.gift.position;
    p.x = r.from.x + (r.site.x - r.from.x) * u;
    p.z = r.from.z + (r.site.z - r.from.z) * u;
    p.y = r.from.y + (r.site.y + 0.2 - r.from.y) * u + Math.sin(u * Math.PI) * a.giftArcHeight;
    if (r.t > a.hopSeconds) {
      const du = (r.t - a.hopSeconds) / a.dropSeconds;
      p.y = r.site.y + 0.2 - Math.min(1, du) * (r.site.y + 0.2 - mouthY);
      r.gift.scale.setScalar(a.giftScale * Math.max(0.05, 1 - du * 0.8));
    }
    r.gift.rotation.y += dt * 8;
    if (r.t >= total) this.finish();
  }

  private finish(): void {
    const r = this.run!;
    this.run = null;
    this.player.lift = 0;
    this.scene.remove(r.gift);
    disposeObject(r.gift);
    this.bus.emit('delivery:complete', { houseId: r.site.id });
  }

  dispose(): void {
    this.off();
    if (this.run) {
      this.scene.remove(this.run.gift);
      disposeObject(this.run.gift);
      this.run = null;
    }
    this.player.lift = 0;
  }
}
