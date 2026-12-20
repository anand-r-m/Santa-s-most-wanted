/**
 * Interior prop feedback (board 10): toys get a faint cyan base ring (so a careful player can avoid them)
 * plus their dashed squeak-radius ring on approach, and squash when squeaked; the gold dashed drop ring
 * under the tree pulses until the gift is placed; the hearth exit ring lights up once it's open;
 * the gift arcs from Santa to the tree with a sparkle burst; the cookies get eaten; the kid's letter
 * lies on the bedside table with a gold ring until it's read; hiding spots get soft blue rings.
 */
import * as THREE from 'three';
import type { AssetRegistry } from '../../core/assets/registry';
import type { RoomPlan } from '../../world/roomPlan';
import type { InteriorConfig } from '../../systems/interiorConfig';
import type { BuiltInterior } from './interiorBuilder';
import { ringMesh } from '../../render/rings';
import { Sparkles } from '../../render/particles/sparkles';
import { Puffs } from '../../render/particles/puffs';
import { PAL } from '../../render/procedural/palette';
import { disposeObject } from '../../render/renderer';

const CYAN = '#9FF3FF';
const GOLD = '#F2C94C';

interface HideView {
  ring: THREE.Mesh;
  id: string;
}

interface ToyView {
  obj: THREE.Object3D;
  base: THREE.Mesh;
  warn: THREE.Mesh;
  squish: number;
}

export class InteriorProps {
  readonly root = new THREE.Group();
  readonly soot: Puffs;
  private sparkles: Sparkles;
  private toys = new Map<string, ToyView>();
  private drop: THREE.Mesh;
  private exit: THREE.Mesh;
  private gift: THREE.Object3D;
  private giftFrom = new THREE.Vector3();
  private placing = false;
  private letterRing: THREE.Mesh;
  private letterPaper: THREE.Object3D;
  private hides: HideView[] = [];
  private hiddenId: string | null = null;

  constructor(scene: THREE.Scene, private built: BuiltInterior, plan: RoomPlan, private cfg: InteriorConfig, assets: AssetRegistry, spawn: { x: number; z: number }) {
    this.root.name = 'interior-props';
    scene.add(this.root);
    for (const t of plan.toys) {
      const obj = built.toys.get(t.id);
      if (!obj) continue;
      const base = ringMesh(0.34, CYAN, 0.45, 0.08);
      const warn = ringMesh(cfg.noise.toy.radius, CYAN, 0.5, 0.06, 28);
      base.position.set(t.x, 0.03, t.z);
      warn.position.set(t.x, 0.035, t.z);
      warn.visible = false;
      this.root.add(base, warn);
      this.toys.set(t.id, { obj, base, warn, squish: 0 });
    }
    this.drop = ringMesh(0.62, GOLD, 0.85, 0.1, 14);
    this.drop.position.set(built.drop.x, 0.04, built.drop.z);
    this.exit = ringMesh(0.7, GOLD, 0.85, 0.12);
    this.exit.position.set(spawn.x, 0.04, spawn.z);
    this.exit.visible = false;
    this.gift = assets.create(cfg.gift.model).root;
    this.gift.scale.multiplyScalar(cfg.gift.scale);
    this.gift.visible = false;
    this.root.add(this.drop, this.exit, this.gift);
    // The letter: cream paper with a red seal, on the bedside table, under a pulsing gold ring.
    const L = plan.letter;
    this.letterPaper = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.22), new THREE.MeshLambertMaterial({ color: '#F3F0E6' }));
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 8), new THREE.MeshLambertMaterial({ color: PAL.santaRed }));
    seal.position.set(0, 0.01, 0.02);
    this.letterPaper.add(paper, seal);
    this.letterPaper.position.set(L.x, L.y + 0.012, L.z);
    this.letterPaper.rotation.y = 0.35;
    this.letterRing = ringMesh(0.55, cfg.letter.ringColor, 0.85, 0.09, 14);
    this.letterRing.position.set(L.x, 0.04, L.z);
    this.root.add(this.letterPaper, this.letterRing);
    // Hiding spots: a faint dashed ring that brightens while Santa is hidden there.
    for (const hd of plan.hides) {
      const r = Math.hypot(hd.x1 - hd.x0, hd.z1 - hd.z0) / 2 + cfg.hide.range * 0.55;
      const ring = ringMesh(r, cfg.hide.ringColor, cfg.hide.ringOpacity, 0.07, 18);
      ring.position.set((hd.x0 + hd.x1) / 2, 0.035, (hd.z0 + hd.z1) / 2);
      this.root.add(ring);
      this.hides.push({ ring, id: hd.id });
    }
    this.sparkles = new Sparkles(GOLD, 0.14, 0.9);
    this.soot = new Puffs(32, PAL.gastDark);
    scene.add(this.sparkles.mesh, this.soot.mesh);
  }

  /** Which hiding spot Santa is in now (null = none). */
  setHidden(id: string | null): void {
    this.hiddenId = id;
  }

  /** The letter was read: the ring goes, the paper stays. */
  letterRead(): void {
    this.letterRing.visible = false;
  }

  squeak(toyId: string): void {
    const v = this.toys.get(toyId);
    if (v) v.squish = 1;
  }

  /** The gift leaves Santa's hands. */
  startPlace(px: number, pz: number): void {
    this.placing = true;
    this.giftFrom.set(px, 0.9, pz);
    this.gift.visible = true;
  }

  /** It landed under the tree. */
  giftLanded(): void {
    this.placing = false;
    this.gift.position.set(this.built.drop.x, 0, this.built.drop.z);
    this.gift.rotation.y = 0.4;
    this.sparkles.burst(this.built.drop.x, 0.6, this.built.drop.z, 28);
  }

  /** Bitten cookie: keep one smaller cookie, hide the rest of the plate's cookies. */
  eatCookies(): void {
    const c = this.built.cookies;
    if (!c) return;
    let kept = false;
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const col = (m.material as THREE.MeshLambertMaterial).color?.getHex();
      if (col !== PAL.kraft && col !== PAL.cocoa) return;
      if (col === PAL.kraft && !kept) {
        kept = true;
        m.scale.setScalar(0.65);
      } else m.visible = false;
    });
    this.sparkles.burst(c.position.x, c.position.y + 0.2, c.position.z, 8);
  }

  update(dt: number, t: number, s: { px: number; pz: number; canPlace: boolean; exitActive: boolean; placeU: number }): void {
    this.sparkles.update(dt);
    this.soot.update(dt);
    const pulse = 1 + Math.sin(t * Math.PI * 2) * 0.06;
    this.drop.visible = s.canPlace || this.placing;
    this.drop.scale.setScalar(0.62 * pulse);
    this.letterRing.scale.setScalar(0.55 * pulse);
    for (const hv of this.hides) (hv.ring.material as THREE.MeshBasicMaterial).opacity = hv.id === this.hiddenId ? 0.85 : this.cfg.hide.ringOpacity;
    this.exit.visible = s.exitActive;
    this.exit.scale.setScalar(0.7 * pulse);
    const ar = this.cfg.noise.toy.approachRadius;
    for (const v of this.toys.values()) {
      const near = Math.hypot(v.obj.position.x - s.px, v.obj.position.z - s.pz) <= ar;
      v.warn.visible = near || v.squish > 0;
      (v.warn.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2));
      v.squish = Math.max(0, v.squish - dt * 3);
      const k = Math.sin(v.squish * Math.PI);
      v.obj.scale.set(1 + 0.35 * k, 1 - 0.45 * k, 1 + 0.35 * k);
    }
    if (this.placing) {
      const u = Math.min(1, s.placeU);
      const d = this.built.drop, f = this.giftFrom;
      this.gift.position.set(f.x + (d.x - f.x) * u, f.y * (1 - u) + Math.sin(u * Math.PI) * 0.8, f.z + (d.z - f.z) * u);
      this.gift.rotation.y += dt * 9;
    }
  }

  dispose(): void {
    this.sparkles.mesh.removeFromParent();
    this.sparkles.dispose();
    this.soot.mesh.removeFromParent();
    this.soot.dispose();
    disposeObject(this.root);
    this.root.removeFromParent();
  }
}
