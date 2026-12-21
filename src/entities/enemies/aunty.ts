/**
 * The Neighbourhood Aunty (R3 Kerala): walks between houses and pauses to chat at gates.
 * When she spots Santa she does NOT raise Wanted; she walks up to him to force a dialogue.
 */
import type { Perception } from '../../world/detection';
import { EnemyBrain, type BrainInput } from './brain';

export class AuntyBrain extends EnemyBrain {
  protected onSpot(_p: Perception): void {
    this.enter('chase');
    this.emit('spotted');
  }

  protected updateEngaged(inp: BrainInput): void {
    this.track(inp);
    if (this.lost >= this.o.timing.loseSightSeconds) {
      this.emit('lost');
      this.enter('return');
      return;
    }
    this.goal = this.lastKnown;
    this.pace = 'chase';
    this.look = null;
  }
}
