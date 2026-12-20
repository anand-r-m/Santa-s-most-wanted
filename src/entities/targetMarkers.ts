import * as THREE from 'three';
import type { AssetRegistry } from '../core/assets/registry';
import type { EventBus } from '../core/events';
import { disposeObject } from '../render/renderer';
import { Sparkles } from '../render/particles/sparkles';
import { glow, mat, PAL } from '../render/procedural/kit';
import type { BuiltLevel } from '../world/levelBuilder';
import type { DeliveryConfig } from '../systems/deliveryConfig';

export interface MarkerSite {
  id: string;
  /** Chimney top, world space. */
  x: number; y: number; z: number;
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Resolve each target house's chimney top from the built level. */
export function markerSites(built: BuiltLevel, ids: string[]): MarkerSite[] {
  const out: MarkerSite[] = [];
  for (const id of ids) {
    const h = built.houses.get(id);
    if (!h) continue;
    const p = (h.chimney ?? h.root).position;
    out.push({ id, x: p.x, y: h.top, z: p.z });
  }
  return out;
}

/**
 * Floating gift markers over target chimneys, and the "delivered" look: marker removed,
 * a sparkle burst and a wreath on the door. Listens to delivery:done.
 */
export class TargetMarkers {
  private root = new THREE.Group();
  private markers = new Map<string, { group: THREE.Group; gift: THREE.Object3D; phase: number }>();
  private sparkles: Sparkles;
  private tex = glowTexture();
  private glowMat: THREE.SpriteMaterial;
  private off: () => void;

  constructor(
    scene: THREE.Scene,
    private sites: MarkerSite[],
    private built: BuiltLevel,
    assets: AssetRegistry,
    private cfg: DeliveryConfig,
    glowMax: number,
    bus: EventBus,
  ) {
    scene.add(this.root);
    this.root.name = 'target-markers';
    const m = cfg.marker;
    // The soft glow never exceeds render.glowMax.
    this.glowMat = new THREE.SpriteMaterial({
      map: this.tex, color: m.glowColor, transparent: true, opacity: Math.min(m.glowIntensity, glowMax),
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    sites.forEach((s, i) => {
      const group = new THREE.Group();
      group.position.set(s.x, s.y + m.height, s.z);
      const gift = assets.create(m.model).root;
      gift.scale.multiplyScalar(m.scale);
      group.add(gift);
      const sprite = new THREE.Sprite(this.glowMat);
      sprite.scale.setScalar(m.glowSize);
      sprite.position.y = 0.3;
      group.add(sprite);
      this.root.add(group);
      this.markers.set(s.id, { group, gift, phase: i * 1.3 });
    });
    this.sparkles = new Sparkles(cfg.sparkle.color, cfg.sparkle.size, cfg.sparkle.seconds);
    scene.add(this.sparkles.mesh);
    this.off = bus.on('delivery:done', ({ houseId }) => this.setDelivered(houseId));
  }

  update(dt: number, t: number): void {
    const m = this.cfg.marker;
    for (const mk of this.markers.values()) {
      mk.gift.position.y = Math.sin(t * m.bobSpeed + mk.phase) * m.bobAmplitude;
      mk.gift.rotation.y += m.spinSpeed * dt;
    }
    this.sparkles.update(dt);
  }

  private setDelivered(id: string): void {
    const mk = this.markers.get(id);
    if (mk) {
      this.root.remove(mk.group);
      disposeObject(mk.gift);
      this.markers.delete(id);
    }
    const site = this.sites.find((s) => s.id === id);
    if (site) this.sparkles.burst(site.x, site.y + this.cfg.marker.height, site.z, this.cfg.sparkle.count);
    this.addWreath(id);
  }

  /** Wreath on the camera-facing wall, between the two window panes. */
  private addWreath(id: string): void {
    const h = this.built.houses.get(id);
    if (!h) return;
    const w = this.cfg.wreath;
    const box = new THREE.Box3().setFromObject(h.root);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const facesPlusZ = Math.cos(h.root.rotation.y) > 0;
    const g = new THREE.Group();
    g.name = `wreath:${id}`;
    g.add(new THREE.Mesh(new THREE.TorusGeometry(w.radius, w.tube, 6, 14), mat(parseInt(w.color.slice(1), 16))));
    for (const sx of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.IcosahedronGeometry(w.tube * 1.3, 0), glow(parseInt(w.bowColor.slice(1), 16), 0.6));
      bow.position.set(sx * w.tube * 1.6, -w.radius, w.tube);
      g.add(bow);
    }
    const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(w.tube * 0.9, 0), mat(PAL.gold));
    berry.position.set(w.radius * 0.7, w.radius * 0.7, w.tube);
    g.add(berry);
    g.position.set(c.x, box.min.y + size.y * w.height, facesPlusZ ? box.max.z + 0.04 : box.min.z - 0.04);
    if (!facesPlusZ) g.rotation.y = Math.PI;
    this.root.add(g);
  }

  dispose(): void {
    this.off();
    this.sparkles.dispose();
    this.tex.dispose();
    this.glowMat.dispose();
    disposeObject(this.root);
    this.root.parent?.remove(this.root);
  }
}
