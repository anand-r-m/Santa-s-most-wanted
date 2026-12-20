/** Visual-only Santa pose for the drop down the flue and the climb back out (InteriorFlow phases). */
import type { Player } from '../../entities/player';
import type { InteriorFlow } from '../../systems/interiorFlow';

export class SantaPose {
  /** Where Santa started the climb (set when the climb begins). */
  climbFrom = { x: 0, z: 0 };
  private sooted = false;

  constructor(
    private flow: InteriorFlow, private player: Player, private fire: { x: number; z: number }, private spawn: { x: number; z: number },
    private dropHeight: number, private emitSoot: (x: number, z: number, y: number) => void,
  ) {}

  startClimb(): void {
    this.climbFrom = { x: this.player.x, z: this.player.z };
    this.sooted = false;
  }

  update(): void {
    const f = this.flow, pl = this.player, fire = this.fire, H = this.dropHeight;
    const soot = (x: number, z: number, y: number) => {
      if (this.sooted) return;
      this.sooted = true;
      this.emitSoot(x, z, y);
    };
    if (f.phase === 'drop') {
      const u = f.u, split = 0.55;
      pl.motion.facing = 0;
      if (u < split) {
        const k = u / split;
        pl.pose = { x: fire.x, y: H * (1 - k * k), z: fire.z, scale: 0.8 + 0.2 * k };
      } else {
        soot(fire.x, fire.z, 0);
        const k = (u - split) / (1 - split);
        pl.pose = { x: fire.x + (this.spawn.x - fire.x) * k, y: Math.sin(k * Math.PI) * 0.35, z: fire.z + (this.spawn.z - fire.z) * k, scale: 1 };
      }
    } else if (f.phase === 'climb') {
      const u = f.u, split = 0.4, a = this.climbFrom;
      pl.motion.facing = Math.PI;
      if (u < split) {
        const k = u / split;
        pl.pose = { x: a.x + (fire.x - a.x) * k, y: Math.sin(k * Math.PI) * 0.4, z: a.z + (fire.z - a.z) * k, scale: 1 };
      } else {
        soot(fire.x, fire.z, 0);
        const k = (u - split) / (1 - split);
        pl.pose = { x: fire.x, y: H * k * k, z: fire.z, scale: 1 - 0.3 * k };
      }
    } else if (f.phase === 'out') pl.pose = { x: fire.x, y: H, z: fire.z, scale: 0.01 };
    else pl.pose = null;
  }
}
