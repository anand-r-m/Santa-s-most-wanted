/**
 * Chaser brain: tax agents, the camera-trap dad, map-edge reinforcements (and later elite agents).
 * Spotted → chase: run at Santa while visible, then to his last known position; out of sight for
 * loseSightSeconds (or reaching that point blind) → search. Catching is checked by the Enemy (touch).
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput } from './brain';

export class ChaserBrain extends EnemyBrain {
  protected onSpot(_p: Perception): void {
    this.enter('chase');
    this.emit('spotted');
  }

  protected updateEngaged(inp: BrainInput): void {
    if (this.state !== 'chase') return;
    this.track(inp);
    this.pace = 'chase';
    this.goal = this.lastKnown;
    const blindArrival = inp.arrived && !inp.p.sees;
    if (this.lost >= this.o.timing.loseSightSeconds || blindArrival) {
      this.emit('lost');
      this.startSearch(this.lastKnown);
    }
  }
}
