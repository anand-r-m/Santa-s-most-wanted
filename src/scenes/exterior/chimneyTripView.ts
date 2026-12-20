/**
 * Draws the exterior ChimneyTrip: Santa hops from the ground onto the chimney, sinks in with a soot puff
 * (fade to black), and later pops back out (soot) and hops down to where he stood while the fade lifts.
 * (Replaced the M3 hop-and-toss stand-in.)
 */
import type * as THREE from 'three';
import type { BuiltLevel } from '../../world/levelBuilder';
import type { Player } from '../../entities/player';
import type { ChimneyTrip, TripPhase } from '../../systems/chimneyTrip';
import type { UIRoot } from '../../ui/root';
import { Puffs } from '../../render/particles/puffs';
import { setFade } from '../../ui/fade';

/** Chimney brick stack height (render/procedural/a_chimney.ts). */
const CHIMNEY_TOP = 1.4;

export class ChimneyTripView {
  private soot: Puffs;
  private from = { x: 0, z: 0 };
  private mouth = { x: 0, y: 0, z: 0 };
  private last: TripPhase = 'idle';

  constructor(scene: THREE.Scene, private trip: ChimneyTrip, private built: BuiltLevel, private player: Player, private ui: UIRoot, sootColor: string) {
    this.soot = new Puffs(32, parseInt(sootColor.slice(1), 16));
    scene.add(this.soot.mesh);
  }

  private mouthOf(houseId: string): { x: number; y: number; z: number } {
    const h = this.built.houses.get(houseId);
    const c = h?.chimney;
    if (c) return { x: c.position.x, y: c.position.y + CHIMNEY_TOP, z: c.position.z };
    const r = h?.root.position;
    return { x: r?.x ?? this.player.x, y: h?.top ?? 2, z: r?.z ?? this.player.z };
  }

  update(dt: number): void {
    const tr = this.trip, pl = this.player, ph = tr.phase;
    this.soot.update(dt);
    if (ph !== this.last) {
      if (ph === 'hop' && tr.houseId) {
        this.from = { x: pl.x, z: pl.z };
        this.mouth = this.mouthOf(tr.houseId);
      }
      const m = this.mouth;
      if (ph === 'sink' || ph === 'rise') this.soot.emit(m.x, m.z, 12, 0, 0, m.y - 0.1);
      if (ph === 'idle') setFade(this.ui, 0);
      this.last = ph;
    }
    const u = tr.u, a = this.from, m = this.mouth, H = tr.timing.hopHeight;
    if (ph === 'hop') {
      pl.motion.facing = Math.atan2(m.x - a.x, m.z - a.z);
      pl.pose = { x: a.x + (m.x - a.x) * u, y: m.y * u + Math.sin(u * Math.PI) * H, z: a.z + (m.z - a.z) * u, scale: 1 };
    } else if (ph === 'sink') {
      pl.pose = { x: m.x, y: m.y - u * 1.3, z: m.z, scale: 1 - 0.5 * u };
    } else if (ph === 'inside') {
      pl.pose = { x: m.x, y: m.y - 1.3, z: m.z, scale: 0.01 };
    } else if (ph === 'rise') {
      const split = 0.35;
      if (u < split) {
        const k = u / split;
        pl.pose = { x: m.x, y: m.y - 1.3 * (1 - k) + 0.3 * k, z: m.z, scale: 0.5 + 0.5 * k };
      } else {
        const k = (u - split) / (1 - split);
        pl.motion.facing = Math.atan2(a.x - m.x, a.z - m.z);
        const y0 = m.y + 0.3;
        pl.pose = { x: m.x + (a.x - m.x) * k, y: y0 * (1 - k) + Math.sin(k * Math.PI) * H, z: m.z + (a.z - m.z) * k, scale: 1 };
      }
    } else pl.pose = null;
    if (ph !== 'idle') setFade(this.ui, tr.fade);
  }

  dispose(): void {
    this.soot.mesh.removeFromParent();
    this.soot.dispose();
    this.player.pose = null;
  }
}
